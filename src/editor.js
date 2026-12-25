import './editor.css'
import { search, albumFor, badge, storeArt } from './search.js'
import published from '../content/albums.json'
import edition from './edition.json'
import { palette } from './palette.js'
import { remoteArt } from './catalogs.js'

const key = `listening-archive:${location.pathname}:v1`
const sort = (config) => ({
  year: config.year,
  albums: [...config.albums].sort((a, b) => a.rank - b.rank),
})
export const original = sort(published)
const fields = ['date', 'genre', 'trackCount', 'duration', 'url']
function check(config) {
  if (
    !/^\d{4}$/.test(config?.year) ||
    !Array.isArray(config.albums) ||
    config.albums.length !== 10
  )
    throw Error('请填写四位年份及完整的十张专辑。')
  const sorted = sort(config)
  sorted.albums.forEach((a, i) => {
    const text = (s) => typeof s === 'string' && s.trim()
    const meta = a.override ?? {}
    if (
      a.rank !== i + 1 ||
      (a.remoteCover && !remoteArt(a.remoteCover)) ||
      (a.storeCover &&
        (!storeArt(a.storeCover) ||
          !meta.url?.startsWith('https://music.apple.com/'))) ||
      !text(a.title) ||
      !text(a.artist) ||
      typeof a.review !== 'string' ||
      (a.picks != null && (!Array.isArray(a.picks) || !a.picks.every(text))) ||
      (a.coverData &&
        !/^data:image\/(webp|jpeg|png);base64,[a-zA-Z0-9+/]+=*$/.test(
          a.coverData,
        )) ||
      (a.localId && !/^[\w-]+$/.test(a.localId)) ||
      (a.theme &&
        Object.values(a.theme).some(
          (v) => typeof v !== 'string' || !/^#[\da-f]{6}$/i.test(v),
        )) ||
      (meta.url && !/^https?:\/\//i.test(meta.url)) ||
      (meta.cover &&
        (!/^artwork\/[\w ./-]+$/.test(meta.cover) ||
          meta.cover.includes('..'))) ||
      ['date', 'genre', 'url', 'cover'].some(
        (k) => meta[k] != null && typeof meta[k] !== 'string',
      ) ||
      ['trackCount', 'duration'].some(
        (k) => meta[k] != null && (!Number.isInteger(meta[k]) || meta[k] <= 0),
      )
    )
      throw Error(`请检查第 ${i + 1} 张的专辑名、歌手、封面和发行信息。`)
  })
  return sorted
}
export function load() {
  try {
    const value = localStorage.getItem(key)
    if (value) return check(JSON.parse(value))
  } catch {
    /* A disabled or damaged storage area must not block the public gallery. */
  }
  return original
}
export function resolve(a) {
  const base = original.albums.findIndex(
    (b) =>
      a.title === b.title &&
      a.artist === b.artist &&
      a.localId === b.localId &&
      a.mbid === b.mbid &&
      a.country === b.country,
  )
  const data = edition[base] ?? {}
  const meta = Object.fromEntries(
    [...fields, 'cover']
      .filter((k) => Object.hasOwn(a.override ?? {}, k))
      .map((k) => [k, a.override[k]]),
  )
  const colors = { ...data.theme, ...a.theme }
  const { bg, ink, number, accent } = palette({ rank: a.rank, theme: colors })
  const result = {
    ...data,
    ...meta,
    rank: a.rank,
    title: a.title,
    artist: a.artist,
    picks: a.picks,
    review: a.review,
    theme: { ...colors, bg, ink, number, accent },
  }
  if (
    a.storeCover &&
    storeArt(a.storeCover) &&
    a.override?.url?.startsWith('https://music.apple.com/')
  ) {
    result.cover = a.storeCover
    result.store = true
    result.source = 'Apple Music'
    delete result.license
    delete result.illustration
  }
  if (remoteArt(a.remoteCover)) {
    result.cover = a.remoteCover
    result.source = a.override?.source
    result.store = false
    delete result.license
    delete result.illustration
  }
  if (a.coverData) {
    result.store = false
    result.cover = a.coverData
    delete result.license
    delete result.illustration
  }
  return result
}
async function photo(file) {
  if (
    !file ||
    file.size > 20 * 1024 * 1024 ||
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
  )
    throw Error('请选择 20 MB 以内的 JPG、PNG 或 WebP。')
  const image = await createImageBitmap(file)
  const canvas = document.createElement('canvas'),
    ctx = canvas.getContext('2d'),
    scale = Math.min(1, 1080 / Math.max(image.width, image.height))
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  let coverData
  for (let quality = 0.92; quality > 0.3; quality -= 0.1) {
    coverData = canvas.toDataURL('image/webp', quality)
    if (coverData.length < 330000) break
  }
  canvas.width = canvas.height = 60
  ctx.drawImage(image, 0, 0, 60, 60)
  image.close()
  const pixels = ctx
    .getImageData(0, 0, 60, 60)
    .data.filter((_, i) => i % 4 !== 3)
  const { bg, ink, number, accent } = palette({ rank: 1 }, pixels)
  return { coverData, theme: { bg, ink, number, accent } }
}
export function edit(config, index, apply) {
  let draft = structuredClone(config),
    dirty = false
  const panel = document.createElement('dialog')
  panel.id = 'editor'
  panel.setAttribute('aria-labelledby', 'editor-title')
  panel.innerHTML = `<div class="edit-top"><h2 id="editor-title">编辑榜单</h2><label>年度 <input name="year" inputmode="numeric" maxlength="4"></label><button id="dismiss" aria-label="关闭编辑">×</button></div>
 <div class="edit-body"><div class="edit-list" aria-label="选择专辑"></div><div class="edit-fields">
 <div class="lookup"><div class="source-line"><label for="query">搜索专辑</label><select aria-label="搜索来源" id="catalog"><option value="apple">Apple Music</option><option value="mb">MusicBrainz</option><option value="archive">Internet Archive</option></select><select aria-label="商店地区" id="region"><option value="auto">自动选区</option><option value="CN">中国大陆</option><option value="TW">台湾</option><option value="HK">香港</option><option value="JP">日本</option><option value="KR">韩国</option><option value="US">美国</option><option value="GB">英国</option><option value="FR">法国</option><option value="DE">德国</option><option value="CA">加拿大</option></select></div><div><input id="query" type="search" placeholder="只输入专辑名" autocomplete="off" enterkeyhint="search"><button id="find-album">搜索</button></div></div>
 <div id="choices" aria-live="polite"></div>
 <div class="edit-art"><div id="selected-art"></div><div><strong id="chosen-title"></strong><span id="chosen-artist"></span><small id="chosen-meta"></small><div id="chosen-store"></div></div></div>
 <div class="edit-order"><label>排名 <select name="rank" aria-label="调整排名"></select></label><label class="upload">使用自有封面<input type="file" accept="image/jpeg,image/png,image/webp" id="photo"></label></div>
 <label>我的短评 · 可选<textarea name="review" rows="4" placeholder="写下你的听感…"></textarea></label>
 <label>推荐曲目 · 可选，每行一首<textarea name="picks" rows="2"></textarea></label>
 <details><summary>发行信息与配色</summary><div class="meta-form"><label>发行日期<input name="date" placeholder="YYYY-MM-DD"></label><label>音乐风格<input name="genre"></label><label>曲目数<input name="trackCount" type="number" min="1"></label><label>时长（分钟）<input name="duration" type="number" min="1"></label><label>外部链接<input name="url" type="url" placeholder="https://"></label></div><div class="colors"></div></details>
 <details><summary>备份与发布</summary><p>导出包含上传封面的榜单，用于换机或发布。仅上传有权使用的图片。公开发布需要仓库写入权限。</p><button id="export">导出榜单</button> · <label class="import">导入榜单<input id="import" type="file" accept=".json,application/json"></label> · <button id="reset">恢复线上版</button><p>站主：<a href="https://github.com/Mars0205/SelfBuildTools/upload/main/listening-archive/content" target="_blank" rel="noopener noreferrer">在 GitHub 上传 ↗</a> 导出的 albums.json，保持原名并提交到 main，等待自动部署。然后恢复线上版。</p></details>
 </div></div><div class="edit-bottom"><span role="status">仅保存在本浏览器，不会公开发布。</span><button id="save">保存并查看</button></div>`
  const $ = (s) => panel.querySelector(s),
    input = (k) => $(`[name="${k}"]`),
    status = $('[role=status]'),
    list = $('.edit-list'),
    active = () => draft.albums[index]
  const number = (i) => String(i + 1).padStart(2, '0')
  for (let i = 0; i < 10; i++) {
    input('rank').add(new Option(number(i), i))
    const button = document.createElement('button')
    button.innerHTML = '<b></b><img alt=""><span></span>'
    button.firstChild.textContent = number(i)
    button.onclick = () => {
      index = i
      render()
      $('.edit-fields').scrollTop = 0
    }
    list.append(button)
  }
  for (const [k, label] of Object.entries({
    bg: '背景',
    ink: '文字',
    number: '排名',
    accent: '强调',
  }))
    $('.colors').insertAdjacentHTML(
      'beforeend',
      `<label>${label}<input name="${k}" type="color"></label>`,
    )
  function message(text) {
    status.textContent = text
  }
  let generation = 0
  const results = $('#choices'),
    query = $('#query')
  function clearResults() {
    generation++
    results.replaceChildren()
    $('#find-album').disabled = false
  }
  query.oninput = () => clearResults()
  const catalog = $('#catalog'),
    region = $('#region')
  catalog.onchange = region.onchange = () => {
    region.hidden = catalog.value !== 'apple'
    clearResults()
    if (query.value.trim()) $('#find-album').click()
  }
  query.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault()
      $('#find-album').click()
    }
  }
  $('#find-album').onclick = async () => {
    const term = query.value.trim()
    clearResults()
    if (!term) {
      query.focus()
      return
    }
    const ticket = generation
    results.textContent = '正在检索专辑…'
    $('#find-album').disabled = true
    try {
      const matches = await search(term, catalog.value, region.value)
      if (generation !== ticket) return
      results.textContent = matches.length
        ? ''
        : '没有找到匹配的专辑。试试切换来源或地区。'
      for (const match of matches) {
        const row = document.createElement('div'),
          button = document.createElement('button')
        button.innerHTML =
          '<img alt=""><span><strong></strong><small></small></span>'
        button.firstChild.loading = 'lazy'
        button.firstChild.onerror = () => {
          button.firstChild.style.visibility = 'hidden'
        }
        if (storeArt(match.artworkUrl100) || remoteArt(match.artworkUrl100))
          button.firstChild.src = match.artworkUrl100
        button.querySelector('strong').textContent = match.collectionName
        button.querySelector('small').textContent = [
          match.artistName,
          match.releaseDate?.slice(0, 4),
          match.trackCount && `${match.trackCount} 首`,
          match.version,
        ]
          .filter(Boolean)
          .join(' · ')
        button.onclick = async () => {
          if (ticket !== generation) return
          const selection = ++generation
          results.textContent = '正在获取封面和曲目…'
          $('#save').disabled = true
          $('.edit-body').inert = true
          try {
            const updated = await albumFor(match, active())
            if (selection !== generation) return
            draft.albums[index] = updated
            dirty = true
            render()
            message('已选中专辑，保存后在本机展示。')
          } catch {
            if (selection === generation)
              results.textContent = '专辑载入失败，请重新搜索。'
          } finally {
            $('#save').disabled = false
            $('.edit-body').inert = false
          }
        }
        row.append(button)
        if (!match.catalog) row.append(badge(match.collectionViewUrl))
        results.append(row)
      }
    } catch (error) {
      if (generation === ticket)
        results.textContent = `${catalog.selectedOptions[0].text} ${['503', '429'].includes(error.message) ? '服务繁忙' : '连接失败'}，可直接切换来源重试。`
    } finally {
      if (generation === ticket) $('#find-album').disabled = false
    }
  }
  function render() {
    clearResults()
    query.value = ''
    const a = active(),
      view = resolve(a)
    input('year').value = draft.year
    input('rank').value = index
    for (const k of ['review', ...fields])
      input(k).value =
        k === 'duration' && view[k] ? Math.round(view[k] / 60) : (view[k] ?? '')
    input('picks').value = a.picks?.join('\n') ?? ''
    for (const el of panel.querySelectorAll('[type=color]'))
      el.value = view.theme[el.name]
    $('#selected-art').replaceChildren()
    if (view.cover) {
      const im = new Image()
      im.src = view.cover
      im.alt = '封面'
      im.onerror = () => {
        if (im.isConnected) {
          $('#selected-art').textContent = number(index)
          message('该版本暂无可用封面，可改选版本或使用自有封面。')
        }
      }
      $('#selected-art').append(im)
    } else $('#selected-art').textContent = number(index)
    input('url').readOnly = !!a.storeCover
    $('#chosen-title').textContent = a.title
    $('#chosen-artist').textContent = a.artist
    $('#chosen-meta').textContent = [
      view.date?.slice(0, 4),
      view.genre,
      view.trackCount && `${view.trackCount} 首`,
      view.duration && `${Math.round(view.duration / 60)} 分钟`,
    ]
      .filter(Boolean)
      .join(' · ')
    $('#chosen-store').replaceChildren(...(view.store ? [badge(view.url)] : []))
    draft.albums.forEach((item, i) => {
      const button = list.children[i],
        img = button.querySelector('img'),
        art = resolve(item).cover
      button.setAttribute('aria-pressed', i === index)
      button.lastChild.textContent = item.title || '待填写'
      if (art) img.src = art
      else img.removeAttribute('src')
    })
    list.children[index].scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  panel.oninput = (e) => {
    const el = e.target,
      k = el.name
    if (!k) return
    dirty = true
    const a = active(),
      v = el.value
    if (k === 'year') draft.year = Number(v)
    else if (k === 'rank') {
      draft.albums.splice(+v, 0, ...draft.albums.splice(index, 1))
      index = +v
      draft.albums.forEach((item, i) => (item.rank = i + 1))
      render()
    } else if (k === 'picks')
      a.picks = v
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
    else if (el.type === 'color') {
      a.theme = { ...a.theme, [k]: v }
    } else if (fields.includes(k)) {
      a.override = {
        ...a.override,
        [k]: !v
          ? null
          : k === 'duration'
            ? Math.round(Number(v) * 60)
            : k === 'trackCount'
              ? Number(v)
              : v.trim(),
      }
    } else {
      a[k] = v
    }
  }
  async function readFile(el, fn) {
    const file = el.files[0]
    if (!file) return
    el.value = ''
    const body = $('.edit-body')
    body.inert = true
    $('#save').disabled = true
    try {
      await fn(file)
      dirty = true
      render()
    } catch (error) {
      message(error.message)
    } finally {
      body.inert = false
      $('#save').disabled = false
    }
  }
  $('#photo').onchange = (e) =>
    readFile(e.target, async (f) => {
      Object.assign(active(), await photo(f))
      message('封面已更新，配色已自动提取。')
    })
  $('#import').onchange = (e) =>
    readFile(e.target, async (f) => {
      if (f.size > 8e6) throw Error('文件超过 8 MB。')
      const next = check(JSON.parse(await f.text()))
      if (dirty && !confirm('导入将替换未保存的修改，继续吗？')) return
      draft = next
      index = 0
      message('已导入，保存后生效。')
    })
  $('#export').onclick = () => {
    try {
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(check(draft), null, 2) + '\n'], {
          type: 'application/json',
        }),
      )
      const link = document.createElement('a')
      link.href = url
      link.download = 'albums.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 30000)
      message('已导出，尚未公开发布。')
    } catch (e) {
      message(e.message)
    }
  }
  $('#reset').onclick = () => {
    if (confirm('用线上版本替换本机榜单？保存后生效。')) {
      draft = structuredClone(original)
      dirty = true
      render()
      message('已载入线上榜单，点击保存确认。')
    }
  }
  $('#save').onclick = () => {
    try {
      const value = check(draft)
      if (JSON.stringify(value) === JSON.stringify(original))
        localStorage.removeItem(key)
      else localStorage.setItem(key, JSON.stringify(value))
      panel.close()
      apply(value, index)
    } catch (error) {
      message(
        error instanceof DOMException
          ? '本机存储不可用或空间不足，请先导出备份。'
          : error.message,
      )
    }
  }
  function discard() {
    return !dirty || confirm('放弃未保存的修改？')
  }
  $('#dismiss').onclick = () => {
    if (discard()) panel.close()
  }
  panel.oncancel = (e) => {
    if (!discard()) e.preventDefault()
  }
  panel.onclose = () => {
    generation++
    panel.remove()
  }
  document.body.append(panel)
  panel.showModal()
  render()
}
