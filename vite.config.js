import { defineConfig } from 'vite'
import { createHash } from 'node:crypto'

// Pages replaces the entire deployment, but browsers may retain the previous
// HTML. Keep the path valid across deployments and version only the query.
const entries = ['assets/archive.js', 'assets/archive.css']
const previous = {
  js: ['DQKJ_p8-', 'BnqazW7T', 'CtAHm1-M', 'C-bmG96p'],
  css: ['Xr6PPPSR', 'DdtKZPw7'],
}

export default defineConfig({
  base: './',
  build: {
    rolldownOptions: {
      output: {
        entryFileNames: entries[0],
        assetFileNames: (asset) =>
          asset.names.some((name) => name.endsWith('.css'))
            ? entries[1]
            : 'assets/[name]-[hash][extname]',
      },
    },
  },
  plugins: [
    {
      name: 'pages-stable-entrypoints',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler(html, { bundle }) {
          for (const file of entries) {
            const output = bundle[file]
            if (!output || !html.includes(file))
              throw Error(`Missing entry: ${file}`)
            const content =
              output.type === 'chunk' ? output.code : output.source
            const version = createHash('sha256')
              .update(content)
              .digest('hex')
              .slice(0, 12)
            html = html.replaceAll(file, `${file}?v=${version}`)
          }
          return html
        },
      },
      // Tiny bridges for cached HTML from the last hashed releases. No old
      // album data is shipped. These files can go after the migration window.
      generateBundle() {
        for (const [ext, versions] of Object.entries(previous)) {
          for (const hash of versions) {
            this.emitFile({
              type: 'asset',
              fileName: `assets/index-${hash}.${ext}`,
              source:
                ext === 'js'
                  ? `import './archive.js';`
                  : `@import './archive.css';`,
            })
          }
        }
      },
    },
  ],
})
