export const reduced = matchMedia('(prefers-reduced-motion: reduce)')
export function dial(items, show) {
  const area = document.querySelector('main'),
    arc = area.querySelector('.arc'),
    n = items.length
  const wrap = (x) => ((x % n) + n) % n,
    delta = (x) => wrap(x + n / 2) - n / 2
  let pos = 0,
    target = 0,
    velocity = 0,
    last = 0,
    frame,
    drag = null,
    suppress = false
  const thumbs = items.map((item, i) => {
    const el = document.createElement('button')
    el.className = 'thumb'
    el.append(item)
    el.setAttribute('aria-label', item.alt)
    el.onclick = () => go(target + delta(i - target))
    arc.append(el)
    return el
  })
  function render() {
    const small = innerWidth < 760,
      step = arc.clientWidth / (small ? 5.5 : 9.35)
    thumbs.forEach((el, i) => {
      const x = delta(i - pos),
        a = Math.abs(x),
        k = Math.min(1, a)
      const scale = 1 - k * 0.17 - a * 0.041,
        shift = x * (1.19 - 0.044 * a)
      el.style.transform = `translate(-50%,-50%) translate(${shift * step}px,${step * (0.06 * a * a + 0.11 * k)}px) rotate(${x * 8}deg) scale(${scale})`
      el.style.zIndex = Math.round(100 - a * 10)
      el.style.opacity =
        Math.max(0, Math.min(1, (small ? 2.72 : 4.78) - a)) * (1 - a * 0.077)
      el.style.visibility = a >= (small ? 2.72 : 4.78) ? 'hidden' : 'visible'
      el.setAttribute('aria-current', String(i === wrap(target)))
    })
  }
  function tick(now) {
    const dt = Math.min(0.033, (now - last) / 1000)
    last = now
    velocity += (target - pos) * 285 * dt
    velocity *= Math.exp(-23 * dt)
    pos += velocity * dt
    if (
      reduced.matches ||
      (Math.abs(pos - target) < 0.001 && Math.abs(velocity) < 0.02)
    ) {
      pos = target
      velocity = 0
      frame = 0
    } else frame = requestAnimationFrame(tick)
    render()
  }
  function go(next) {
    if (next !== target) {
      const direction = Math.sign(next - target)
      target = next
      show(wrap(next), direction)
    }
    if (!frame) {
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
  }
  function advance(by) {
    drag = null
    go(target + by)
  }
  area.querySelector('.prev').onclick = () => advance(-1)
  area.querySelector('.next').onclick = () => advance(1)
  const overlay = () => !!document.querySelector('dialog[open]')
  window.addEventListener('keydown', (e) => {
    if (overlay() || e.altKey || e.metaKey || e.ctrlKey) return
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault()
      advance(e.key === 'ArrowRight' ? 1 : -1)
    }
  })
  let sum = 0,
    previous = 0,
    fired = -500,
    prevDelta = 0
  window.addEventListener(
    'wheel',
    (e) => {
      if (overlay() || drag || e.ctrlKey) return
      const vertical = Math.abs(e.deltaY) > Math.abs(e.deltaX)
      if (
        vertical &&
        document.documentElement.scrollHeight > innerHeight + 2 &&
        !arc.contains(e.target)
      )
        return
      e.preventDefault()
      const value =
          (vertical ? e.deltaY : e.deltaX) *
          (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? 90 : 1),
        now = performance.now()
      if (now - previous > 130 || value * prevDelta < 0) sum = 0
      const tail =
        now - previous < 75 &&
        Math.abs(value) < 45 &&
        Math.abs(value) <= Math.abs(prevDelta) + 1
      previous = now
      prevDelta = value
      if (now - fired < 175 || (tail && now - fired < 480)) {
        sum = 0
        return
      }
      sum += value
      if (Math.abs(sum) >= 38) {
        advance(Math.sign(sum))
        sum = 0
        fired = now
      }
    },
    { passive: false },
  )
  area.addEventListener('pointerdown', (e) => {
    if (
      !e.isPrimary ||
      e.button !== 0 ||
      overlay() ||
      e.target.closest('a,.next,.prev,article')
    )
      return
    suppress = false
    drag = {
      x: e.clientX,
      y: e.clientY,
      start: pos,
      last: e.clientX,
      time: e.timeStamp,
      v: 0,
      id: e.pointerId,
    }
  })
  area.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (!drag.lock) {
      if (Math.hypot(dx, dy) < 7) return
      if (Math.abs(dx) < Math.abs(dy)) {
        drag = null
        return
      }
      area.setPointerCapture(e.pointerId)
      drag.lock = true
      suppress = true
      cancelAnimationFrame(frame)
      frame = 0
      velocity = 0
    }
    const unit = Math.max(78, Math.min(160, innerWidth * 0.17))
    pos = drag.start - dx / unit
    const dt = e.timeStamp - drag.time
    if (dt > 0) {
      drag.v = 0.55 * drag.v + (0.45 * (drag.last - e.clientX)) / unit / dt
      drag.time = e.timeStamp
      drag.last = e.clientX
    }
    const next = Math.round(pos)
    if (next !== target) {
      const dir = Math.sign(next - target)
      target = next
      show(wrap(target), dir)
    }
    render()
  })
  function end(e) {
    if (drag?.id !== e.pointerId) return
    if (drag.lock) {
      const v =
        e.type === 'pointerup' && e.timeStamp - drag.time < 95 ? drag.v : 0
      go(Math.round(pos + Math.max(-1.5, Math.min(1.5, v * 115))))
    }
    drag = null
  }
  window.addEventListener('pointerup', end)
  window.addEventListener('pointercancel', end)
  area.addEventListener(
    'click',
    (e) => {
      if (suppress && e.detail) {
        e.stopPropagation()
        suppress = false
      }
    },
    true,
  )
  new ResizeObserver(render).observe(arc)
  render()
  show(0, 1)
  return (i) => go(target + delta(i - target))
}
