import { collect } from './content.mjs'
import { createServer, build } from 'vitepress'
import { preview } from 'vite'
import { watch, mkdirSync } from 'node:fs'
import { localApi } from './social.mjs'
import { manage } from './manage/server.mjs'

const mode = process.argv[2]
const dir = 'docs'
const base = process.env.SITE_BASE || '/'
const options = {
  host: '127.0.0.1',
  port: Number(process.env.PORT || (mode === 'preview' ? 4173 : 5173)),
  strictPort: true,
}
const site = 'http://127.0.0.1:' + options.port + base.slice(0, -1)
if (mode === 'build') {
  collect()
  await build(dir)
} else if (mode === 'manage') {
  manage({ site })
} else if (mode === 'dev') {
  mkdirSync('private', { recursive: true, mode: 0o700 })
  collect()
  const server = await createServer(dir, options)
  await server.listen()
  server.printUrls()
  manage({ site })
  let pending
  function reload() {
    clearTimeout(pending)
    pending = setTimeout(() => {
      try {
        collect()
        server.ws.send({ type: 'full-reload' })
      } catch (error) {
        console.error('内容未重新生成：' + error.message)
        server.ws.send({
          type: 'error',
          err: { message: '发布设置错误，请检查开发终端。', stack: '' },
        })
      }
    }, 180)
  }
  for (const source of ['content', 'private']) watch(source, { recursive: true }, reload)
} else if (mode === 'preview') {
  collect()
  await build(dir)
  const social = localApi(options.port)
  const server = await preview({
    root: dir,
    base,
    configFile: false,
    build: { outDir: '.vitepress/dist' },
    preview: options,
    plugins: [
      {
        name: 'local-social',
        configurePreviewServer(server) {
          server.middlewares.use(social)
        },
      },
    ],
  })
  server.printUrls()
} else throw Error('请使用 dev / build / preview / manage')
