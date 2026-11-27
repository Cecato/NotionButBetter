import express from 'express'
import http from 'node:http'
import { randomUUID } from 'node:crypto'
import { mkdirSync, rmSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { Store, fail } from './store.mjs'
import { attachSync } from './sync.mjs'
import { importWorkspace } from './import.mjs'
import { access } from './access.mjs'
import { lockInstance } from './instance-lock.mjs'
const directory = process.env.ATLAS_DATA || 'data'
mkdirSync(directory, { recursive: true })
const instanceLock = lockInstance(directory)
const store = new Store(directory)
const port = Number(process.env.PORT || 4173)
const app = express(),
  server = http.createServer(app),
  clients = new Set()
const dev = process.env.ATLAS_DEV === '1'
const origin = process.env.ATLAS_ORIGIN
if (
  origin &&
  (!origin.startsWith('https://') || new URL(origin).origin !== origin)
)
  throw Error('ATLAS_ORIGIN deve ser uma origem HTTPS.')
const auth = access(process.env.ATLAS_USERS, origin)
function allowed(req) {
  if (origin)
    return (
      req.headers.host === new URL(origin).host &&
      (!req.headers.origin || req.headers.origin === origin)
    )
  const hosts = [
    `127.0.0.1:${port}`,
    `localhost:${port}`,
    ...(dev ? ['localhost:5173', '127.0.0.1:5173'] : []),
  ]
  return (
    hosts.includes(req.headers.host) &&
    (!req.headers.origin || req.headers.origin === 'http://' + req.headers.host)
  )
}
app.disable('x-powered-by')
app.use((req, res, next) => {
  if (!allowed(req)) return res.sendStatus(403)
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'X-Frame-Options': 'DENY',
  })
  if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store')
  next()
})
app.use(express.urlencoded({ extended: false, limit: '4kb' }))
app.use(auth.middleware)
app.post('/api/import/notion', express.json({ limit: '80mb' }), (req, res) => {
  importWorkspace(store, req.body)
  broadcast()
  res.status(201).json({ ok: true })
})
app.use(express.json({ limit: '8mb' }))
const broadcast = () => {
  for (const res of clients) res.write('data: update\n\n')
}
app.get('/api/events', (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', Connection: 'keep-alive' })
  res.flushHeaders()
  clients.add(res)
  req.on('close', () => clients.delete(res))
})
app.get('/api/state', (req, res) =>
  res.json({
    pages: store.list(),
    epoch: store.epoch,
    user: req.user,
    shared: !!process.env.ATLAS_USERS,
  }),
)
app.get('/api/pages/:id/discussion', (req, res) => {
  store.get(req.params.id)
  const comments = store.db
    .prepare(
      'SELECT id,author,body,at,resolved FROM comments WHERE page=? ORDER BY id',
    )
    .all(req.params.id)
  const incoming = store.db
    .prepare('SELECT source FROM links WHERE target=?')
    .all(req.params.id)
    .map((r) => r.source)
    .filter((id) => store.available(id))
  res.json({ comments, incoming })
})
app.post('/api/pages/:id/comments', (req, res) => {
  if (!store.available(req.params.id)) fail('Página na lixeira.')
  const body = req.body?.body
  if (typeof body !== 'string' || !body.trim()) fail('Digite um comentário.')
  store.db
    .prepare('INSERT INTO comments(page,author,body,at) VALUES(?,?,?,?)')
    .run(req.params.id, req.user.name, body.trim(), new Date().toISOString())
  broadcast()
  res.status(201).json({ ok: true })
})
app.patch('/api/pages/:id/comments/:comment', (req, res) => {
  const result = store.db
    .prepare('UPDATE comments SET resolved=? WHERE page=? AND id=?')
    .run(req.body.resolved ? 1 : 0, req.params.id, req.params.comment)
  if (!result.changes) fail('Comentário inexistente.', 404)
  broadcast()
  res.json({ ok: true })
})
app.get('/api/search', (req, res) => {
  const q = String(req.query.q || '').toLocaleLowerCase()
  res.json(
    store.db
      .prepare('SELECT id,title,search,meta FROM pages WHERE trashed=0')
      .all()
      .filter(
        (p) =>
          [p.title, p.search, JSON.parse(p.meta).description].some((x) =>
            x?.toLocaleLowerCase().includes(q),
          ) && store.available(p.id),
      )
      .map((p) => p.id),
  )
})
app.post('/api/pages', (req, res) => {
  const { title, parent, kind } = req.body
  const id = store.create({ title, parent, kind })
  broadcast()
  res.status(201).json({ id })
})
app.patch('/api/pages/:id', (req, res) => {
  store.patch(req.params.id, req.body)
  broadcast()
  res.json({ ok: true })
})
app.post('/api/pages/:id/order', (req, res) => {
  store.tx(() => {
    const page = store.get(req.params.id),
      other = store.get(req.body.other)
    if (page.parent !== other.parent) fail('Escolha páginas no mesmo nível.')
    store.patch(page.id, { position: other.position })
    store.patch(other.id, { position: page.position })
  })
  broadcast()
  res.json({ ok: true })
})
app.post('/api/pages/:id/duplicate', (req, res) => {
  const id = store.duplicate(req.params.id)
  broadcast()
  res.json({ id })
})
app.get('/api/pages/:id/history', (req, res) =>
  res.json(
    store.db
      .prepare(
        'SELECT id,at,author FROM revisions WHERE page=? ORDER BY id DESC',
      )
      .all(req.params.id),
  ),
)
app.post('/api/pages/:id/history/:revision', (req, res) => {
  const p = store.get(req.params.id)
  const rev =
    store.db
      .prepare('SELECT doc FROM revisions WHERE page=? AND id=?')
      .get(p.id, req.params.revision) || fail('Versão inexistente.', 404)
  const id = store.tx(() => {
    const id = store.create({ title: p.title + ' (versão recuperada)' })
    store.db.prepare('UPDATE pages SET doc=? WHERE id=?').run(rev.doc, id)
    store.indexSnapshot(id, rev.doc)
    return id
  })
  broadcast()
  res.json({ id })
})
app.post(
  '/api/files',
  express.raw({ type: 'application/octet-stream', limit: '64mb' }),
  (req, res) => {
    if (!Buffer.isBuffer(req.body)) fail('Arquivo inválido.')
    const name = decodeURIComponent(String(req.headers['x-name'] || 'arquivo')),
      mime = String(req.headers['x-mime'] || ''),
      id = randomUUID()
    const safe =
      /^(image\/(png|jpeg|gif|webp|avif)|video\/(mp4|webm)|audio\/(mpeg|wav|ogg|mp4|webm))$/.test(
        mime,
      )
        ? mime
        : 'application/octet-stream'
    store.db
      .prepare('INSERT INTO files VALUES(?,?,?,?)')
      .run(id, name, safe, req.body)
    res.json({ url: '/api/files/' + id })
  },
)
app.get('/api/files/:id', (req, res) => {
  const f =
    store.db.prepare('SELECT * FROM files WHERE id=?').get(req.params.id) ||
    fail('Arquivo inexistente.', 404)
  res.set('Content-Security-Policy', "default-src 'none'; sandbox")
  if (f.mime === 'application/octet-stream')
    res.attachment(f.name.replace(/[\r\n]/g, '_'))
  res.type(f.mime).send(Buffer.from(f.bytes))
})
app.get('/api/backup', (_, res) => {
  const path = join(store.dir, randomUUID() + '.sqlite')
  store.backup(path)
  res.download(path, 'atlas-backup.sqlite', () => rmSync(path, { force: true }))
})
app.use(express.static(resolve('dist')))
app.use((err, req, res, next) => {
  console.error(err.message)
  res
    .status(err.status || 400)
    .json({
      error: err.status ? err.message : 'Não foi possível concluir a operação.',
    })
})
attachSync(server, store, allowed, auth.who)
const backups = join(store.dir, 'backups')
mkdirSync(backups, { recursive: true })
function backupDaily() {
  const date = new Date().toISOString().slice(0, 10)
  const latest = store.db
    .prepare("SELECT value FROM settings WHERE key='lastBackup'")
    .get()?.value
  if (latest !== date) {
    store.backup(join(backups, date + '-' + randomUUID() + '.sqlite'))
    store.db
      .prepare("INSERT OR REPLACE INTO settings VALUES('lastBackup',?)")
      .run(date)
  }
}
backupDaily()
setInterval(backupDaily, 3600000).unref()
server.listen(port, '127.0.0.1', () =>
  console.log('Atlas em http://127.0.0.1:' + port),
)
