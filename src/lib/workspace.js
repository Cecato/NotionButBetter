// Workspace: Yjs (CRDT) + on-disk persistence (.nbb file) + P2P sync via Hyperswarm (no server of our own)
import * as Y from 'yjs'
import * as awarenessProtocol from 'y-protocols/awareness'
import { fork } from 'child_process'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { EventEmitter } from 'events'
import { t } from './i18n'

const LOCAL = 'local-origin'
const MAGIC = Buffer.from('NBB1')
function wrapNbb (name, key, update) {
  const header = Buffer.from(JSON.stringify({ v: 1, app: 'notionbutbetter', name, key, saved: new Date().toISOString() }))
  const len = Buffer.alloc(4); len.writeUInt32BE(header.length)
  return Buffer.concat([MAGIC, len, header, Buffer.from(update)])
}
function encodeNbb (ws) { return wrapNbb(ws.name, ws.project.key, Y.encodeStateAsUpdate(ws.doc)) }
function decodeNbb (buf) {
  if (buf.length < 8 || !buf.subarray(0, 4).equals(MAGIC)) throw new Error(t('err.invalidFile'))
  const hl = buf.readUInt32BE(4)
  const header = JSON.parse(buf.subarray(8, 8 + hl).toString('utf8'))
  return { header, update: new Uint8Array(buf.subarray(8 + hl)) }
}
const uid = () => crypto.randomBytes(6).toString('hex')

const STATUSES = [
  { id: 'todo', key: 'status.todo', color: '#8b8b8b' },
  { id: 'doing', key: 'status.doing', color: '#4a9eff' },
  { id: 'review', key: 'status.review', color: '#e8a838' },
  { id: 'done', key: 'status.done', color: '#4caf7d' }
]
const PRIORITIES = [
  { id: 'low', key: 'prio.low' }, { id: 'mid', key: 'prio.mid' }, { id: 'high', key: 'prio.high' }
]

class Workspace extends EventEmitter {
  constructor (project, profile) {
    super()
    this.project = project // {id, key, name, file}
    this.profile = profile // {id, name, color}
    this.file = project.file
    this.doc = new Y.Doc()
    this.nodes = this.doc.getMap('nodes')
    this.tasks = this.doc.getMap('tasks')
    this.members = this.doc.getMap('members')
    this.meta = this.doc.getMap('meta')
    this.comments = this.doc.getMap('comments') // id -> Y.Map {page, author, authorId, body, at, resolved}
    this.files = this.doc.getMap('files') // id -> Y.Map {name, mime, data: Uint8Array} (covers, attachments)
    this.peers = new Set()
    this.awareness = new awarenessProtocol.Awareness(this.doc)
    this.awareness.setLocalState({ user: { id: profile.id, name: profile.name, color: profile.color }, page: null })

    this._lastHash = null
    if (fs.existsSync(this.file)) {
      try { this._mergeFile(true) } catch (e) { console.error('load', e); this.loadError = String(e.message || e) }
    }
    this.doc.on('update', (u, origin) => {
      this._scheduleSave()
      this._broadcast(1, u, origin)
    })
    this.awareness.on('update', ({ added, updated, removed }, origin) => {
      this._broadcast(2, awarenessProtocol.encodeAwarenessUpdate(this.awareness, added.concat(updated, removed)), origin)
      this.emit('awareness')
    })
    this.doc.on('afterTransaction', () => this.emit('change'))
    this.nodes.observeDeep(() => this.emit('tree'))
    this.members.observe(() => this.emit('members'))
    this.meta.observe(() => this.emit('meta'))
  }

  get name () { return this.meta.get('name') || this.project.name }

  init (isCreator, template) {
    this.doc.transact(() => {
      this.members.set(this.profile.id, { name: this.profile.name, color: this.profile.color })
      if (isCreator && !this.meta.get('name')) {
        this.meta.set('name', this.project.name)
        this._seed(template)
      }
    }, LOCAL)
    this.saveNow(); this._watchFile()
    this._startNet()
  }

  // Initial content, written in the language active when the project is created.
  _seed (template = 'default') {
    const f = (k, i, parent = null) => this.addNode({ type: 'folder', parent, title: t(k), icon: i })
    const pg = (k, i, parent = null) => this.addNode({ type: 'page', parent, title: t(k), icon: i })
    const board = (parent = null) => this.addNode({ type: 'board', parent, title: t('seed.tasks'), icon: '✅' })
    if (template === 'blank') { pg('seed.firstPage', '📄'); return }
    const welcome = pg('seed.welcome', '👋')
    if (template === 'gamedev') {
      const gd = f('seed.gameDesign', '🎮'); const art = f('seed.art', '🎨'); const code = f('seed.code', '💻'); f('seed.audio', '🔊')
      board()
      pg('seed.gdd', '📜', gd); pg('seed.mechanics', '⚙️', gd); pg('seed.references', '🖼️', art); pg('seed.architecture', '🧩', code)
    } else {
      const docs = f('seed.docs', '📚'); f('seed.projects', '🚀')
      board()
      pg('seed.notes', '📝', docs); pg('seed.meetings', '🗓️', docs)
    }
    const arr = this.blocks(welcome)
    arr.delete(0, arr.length)
    const b = (type, key) => this.addBlock(welcome, 1e9, type, t(key))
    b('h1', 'seed.w.h1'); b('text', 'seed.w.p'); b('h2', 'seed.w.h2')
    b('bullet', 'seed.w.b1'); b('bullet', 'seed.w.b2'); b('bullet', 'seed.w.b3'); b('bullet', 'seed.w.b4')
    b('todo', 'seed.w.todo')
  }

  // ---------- persistence (single .nbb file = backup + folder sync) ----------
  encode () { return encodeNbb(this) }
  _hash (buf) { return crypto.createHash('sha1').update(buf).digest('hex') }
  // read the file from disk and merge it into the doc (CRDT: nothing is ever lost)
  _mergeFile (initial) {
    const buf = fs.readFileSync(this.file)
    const h = this._hash(buf)
    if (!initial && h === this._lastHash) return false
    const { update } = decodeNbb(buf)
    Y.applyUpdate(this.doc, update, 'file')
    this._lastHash = h
    return true
  }
  _scheduleSave () {
    clearTimeout(this._st)
    this._st = setTimeout(() => this.saveNow(), 400)
  }
  saveNow () {
    if (this.loadError) return // never overwrite a file we could not read
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true })
      const buf = this.encode()
      const tmp = this.file + '.tmp'
      fs.writeFileSync(tmp, buf)
      fs.renameSync(tmp, this.file)
      this._lastHash = this._hash(buf)
      this.lastSaved = { at: Date.now(), size: buf.length }
      this.saveError = null
      this.emit('saved')
    } catch (e) { console.error('save', e); this.saveError = String(e.message || e); this.emit('saveError') }
  }
  _watchFile () {
    this._unwatch()
    try {
      const dir = path.dirname(this.file); const base = path.basename(this.file)
      this._watcher = fs.watch(dir, (ev, name) => {
        if (name && name !== base) return
        clearTimeout(this._wt)
        this._wt = setTimeout(() => {
          try { if (fs.existsSync(this.file) && this._mergeFile(false)) { this.emit('fileMerged'); this.saveNow() } } catch (e) { console.error('watch', e) }
        }, 600)
      })
      this._watcher.on('error', () => {})
    } catch (e) { console.error('watch', e) }
  }
  _unwatch () { if (this._watcher) { try { this._watcher.close() } catch {} this._watcher = null } }
  // merge a .nbb that came from outside (a friend's backup, etc.)
  importBuffer (buf) {
    const { header, update } = decodeNbb(buf)
    if (header.key && header.key !== this.project.key) throw new Error(t('err.wrongProject'))
    Y.applyUpdate(this.doc, update, 'import')
    this.saveNow()
  }
  exportTo (file) { fs.writeFileSync(file, this.encode()) }
  moveFileTo (file) {
    this._unwatch()
    this.file = file; this.project.file = file
    this._lastHash = null
    if (fs.existsSync(file)) { try { this._mergeFile(true) } catch (e) { throw e } }
    this.saveNow(); this._watchFile()
    this.emit('fileMoved')
  }

  // ---------- P2P network (separate Node process: netproc.js) ----------
  _startNet () {
    try {
      this.peerById = new Map()
      this.child = fork(path.join(__dirname, 'netproc.js'), [], {
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, serialization: 'advanced', stdio: ['ignore', 'inherit', 'inherit', 'ipc']
      })
      this.child.on('error', e => { this.netError = String(e); console.error('net', e) })
      this.child.on('message', m => this._onNet(m))
      this.child.on('exit', () => { this.child = null; this.peers.clear(); this.emit('peers') })
      this.child.send({ t: 'start', key: this.project.key })
    } catch (e) { console.error('net', e); this.netError = String(e) }
  }
  _onNet (m) {
    if (m.t === 'ready') { this.netReady = true; this.emit('peers') }
    else if (m.t === 'open') {
      const peer = { id: m.id, clients: new Set() }
      this.peers.add(peer); this.peerById.set(m.id, peer)
      this._send(peer, 0, Y.encodeStateVector(this.doc))
      this._send(peer, 2, awarenessProtocol.encodeAwarenessUpdate(this.awareness, [...this.awareness.getStates().keys()]))
      this.emit('peers')
    } else if (m.t === 'close') {
      const peer = this.peerById.get(m.id); if (!peer) return
      this.peers.delete(peer); this.peerById.delete(m.id)
      if (peer.clients.size) awarenessProtocol.removeAwarenessStates(this.awareness, [...peer.clients], 'peer-gone')
      this.emit('peers')
    } else if (m.t === 'msg') {
      const peer = this.peerById.get(m.id); if (!peer) return
      try { this._onMsg(peer, m.type, m.payload) } catch (e) { console.error('msg', e) }
    }
  }
  _send (peer, type, payload) { if (this.child) try { this.child.send({ t: 'to', id: peer.id, type, payload }) } catch {} }
  _broadcast (type, payload, except) {
    if (!this.child || !this.peers.size) return
    try { this.child.send({ t: 'all', type, payload, except: except && except.id }) } catch {}
  }
  _onMsg (peer, type, payload) {
    if (type === 0) this._send(peer, 1, Y.encodeStateAsUpdate(this.doc, payload))
    else if (type === 1) Y.applyUpdate(this.doc, payload, peer)
    else if (type === 2) {
      const before = new Set(this.awareness.getStates().keys())
      awarenessProtocol.applyAwarenessUpdate(this.awareness, payload, peer)
      for (const id of this.awareness.getStates().keys()) if (!before.has(id) && id !== this.awareness.clientID) peer.clients.add(id)
    }
  }
  get peerCount () { return this.peers.size }
  get online () {
    const out = new Map()
    for (const [cid, st] of this.awareness.getStates()) if (st.user && cid !== this.awareness.clientID) out.set(st.user.id, { ...st.user, page: st.page })
    return [...out.values()]
  }
  // call after changing the profile name/color
  updateProfile () {
    this.doc.transact(() => this.members.set(this.profile.id, { name: this.profile.name, color: this.profile.color }), LOCAL)
    const st = this.awareness.getLocalState()
    this.awareness.setLocalState({ ...st, user: { id: this.profile.id, name: this.profile.name, color: this.profile.color } })
  }
  setPage (id) {
    const s = this.awareness.getLocalState()
    if (s.page === id) return
    this.awareness.setLocalState({ ...s, page: id })
  }

  async close () {
    clearTimeout(this._st); clearTimeout(this._wt); this._unwatch(); this.saveNow()
    try { awarenessProtocol.removeAwarenessStates(this.awareness, [this.awareness.clientID], 'close') } catch {}
    if (this.child) { try { this.child.send({ t: 'stop' }) } catch {}; const c = this.child; setTimeout(() => { try { c.kill() } catch {} }, 1500) }
    this.awareness.destroy(); this.doc.destroy()
  }

  // ---------- tree ----------
  nodeData (id) {
    const m = this.nodes.get(id); if (!m) return null
    return {
      id, type: m.get('type'), parent: m.get('parent') || null, title: m.get('title') || '', icon: m.get('icon') || '📄', order: m.get('order') || 0, trashed: !!m.get('trashed'),
      cover: m.get('cover') || '', description: m.get('description') || '', favorite: !!m.get('favorite'), wide: !!m.get('wide'), locked: !!m.get('locked'),
      template: !!m.get('template'), quick: m.get('quick') || [], created: m.get('created') || 0, updated: m.get('updated') || 0
    }
  }
  allNodes () { const a = []; this.nodes.forEach((m, id) => a.push(this.nodeData(id))); return a }
  children (parent) {
    return this.allNodes().filter(n => !n.trashed && (n.parent || null) === (parent || null)).sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1))
  }
  isVisible (id) {
    let n = this.nodeData(id); let g = 0
    while (n && g++ < 100) { if (n.trashed) return false; if (!n.parent) return true; n = this.nodeData(n.parent) }
    return false
  }
  addNode ({ type, parent, title, icon }) {
    const id = uid()
    const sib = this.children(parent)
    const order = sib.length ? sib[sib.length - 1].order + 1000 : 1000
    const defIcon = { folder: '📁', page: '📄', board: '✅', database: '🗃️' }[type]
    this.doc.transact(() => {
      const m = new Y.Map()
      this.nodes.set(id, m)
      m.set('type', type); m.set('parent', parent || null)
      m.set('title', title ?? t({ folder: 'node.defFolder', page: 'node.defPage', board: 'node.defBoard', database: 'node.defDatabase' }[type]))
      m.set('created', Date.now())
      m.set('icon', icon || defIcon); m.set('order', order)
      if (type === 'page') this.addBlock(id, 0, 'text', '')
      if (type === 'database') {
        m.set('fields', [
          { id: uid(), name: t('db.defStatus'), type: 'status', options: [t('db.todo'), t('db.doing'), t('db.done')] },
          { id: uid(), name: t('db.defDate'), type: 'date' }
        ])
        m.set('views', [{ id: uid(), name: t('db.layout.table'), type: 'table' }])
      }
    }, LOCAL)
    return id
  }
  setNode (id, k, v) { const m = this.nodes.get(id); if (m) this.doc.transact(() => { m.set(k, v); if (k !== 'trashed' || !v) m.set('updated', Date.now()) }, LOCAL) }
  trashNode (id) { this.setNode(id, 'trashed', true) }
  isDescendant (id, ancestor) {
    let n = this.nodeData(id); let g = 0
    while (n && g++ < 100) { if (n.id === ancestor) return true; n = n.parent ? this.nodeData(n.parent) : null }
    return false
  }
  // pos: 'inside' | 'before' | 'after' relative to the target
  moveNode (id, targetId, pos) {
    const target = targetId ? this.nodeData(targetId) : null
    if (targetId && (!target || id === targetId || this.isDescendant(targetId, id))) return
    let parent, order
    if (!targetId) { // dropped on empty space = root, at the end
      parent = null
      const sib = this.children(null).filter(n => n.id !== id)
      order = sib.length ? sib[sib.length - 1].order + 1000 : 1000
    } else if (pos === 'inside') {
      parent = targetId
      const sib = this.children(parent).filter(n => n.id !== id)
      order = sib.length ? sib[sib.length - 1].order + 1000 : 1000
    } else {
      parent = target.parent
      const sib = this.children(parent).filter(n => n.id !== id)
      const i = sib.findIndex(n => n.id === targetId)
      const prev = pos === 'before' ? sib[i - 1] : sib[i]
      const next = pos === 'before' ? sib[i] : sib[i + 1]
      order = prev && next ? (prev.order + next.order) / 2 : prev ? prev.order + 1000 : next.order - 1000
    }
    this.doc.transact(() => { const m = this.nodes.get(id); m.set('parent', parent); m.set('order', order) }, LOCAL)
  }

  // ---------- blocks ----------
  blocks (pageId) { return this.doc.getArray('b:' + pageId) }
  addBlock (pageId, index, type = 'text', text = '') {
    const arr = this.blocks(pageId)
    const m = new Y.Map(); const t = new Y.Text()
    this.doc.transact(() => {
      arr.insert(Math.min(index, arr.length), [m])
      m.set('id', uid()); m.set('type', type); m.set('checked', false); m.set('text', t)
      if (text) t.insert(0, text)
    }, LOCAL)
    return m
  }
  removeBlock (pageId, index) { this.doc.transact(() => this.blocks(pageId).delete(index, 1), LOCAL) }

  // ---------- databases (records are page nodes whose parent is the database) ----------
  records (dbId) { return this.children(dbId) }
  recordValues (id) {
    const m = this.nodes.get(id); if (!m) return null
    let v = m.get('values')
    if (!v) { v = new Y.Map(); this.doc.transact(() => m.set('values', v), LOCAL); v = m.get('values') }
    return v
  }
  getValue (id, fieldId) { const m = this.nodes.get(id); const v = m && m.get('values'); return (v && v.get(fieldId)) || '' }
  setValue (id, fieldId, val) { const v = this.recordValues(id); if (v) this.doc.transact(() => { v.set(fieldId, val); this.nodes.get(id).set('updated', Date.now()) }, LOCAL) }
  dbFields (dbId) { const m = this.nodes.get(dbId); return (m && m.get('fields')) || [] }
  dbViews (dbId) { const m = this.nodes.get(dbId); return (m && m.get('views')) || [] }
  addRecord (dbId, title) { return this.addNode({ type: 'page', parent: dbId, title: title || t('node.defPage') }) }

  // ---------- comments / backlinks ----------
  pageComments (pageId) {
    const a = []; this.comments.forEach((m, id) => { if (m.get('page') === pageId) a.push({ id, author: m.get('author'), authorId: m.get('authorId'), body: m.get('body'), at: m.get('at'), resolved: !!m.get('resolved') }) })
    return a.sort((x, y) => x.at - y.at)
  }
  addComment (pageId, body) {
    const id = uid()
    this.doc.transact(() => {
      const m = new Y.Map(); this.comments.set(id, m)
      m.set('page', pageId); m.set('author', this.profile.name); m.set('authorId', this.profile.id); m.set('body', body); m.set('at', Date.now()); m.set('resolved', false)
    }, LOCAL)
  }
  resolveComment (id, v) { const m = this.comments.get(id); if (m) this.doc.transact(() => m.set('resolved', v), LOCAL) }
  // pages that contain a link block pointing at pageId
  backlinks (pageId) {
    const out = []
    for (const n of this.allNodes()) {
      if (n.trashed || n.id === pageId || !this.isVisible(n.id)) continue
      if (!this.doc.share.has('b:' + n.id)) continue
      if (this.blocks(n.id).toArray().some(m => m.get('type') === 'pagelink' && m.get('ref') === pageId)) out.push(n)
    }
    return out
  }

  // ---------- files (covers, attachments) stored inside the document ----------
  addFile (name, mime, data) {
    const id = uid()
    this.doc.transact(() => { const m = new Y.Map(); this.files.set(id, m); m.set('name', name); m.set('mime', mime); m.set('data', data) }, LOCAL)
    return id
  }
  fileUrl (id) {
    const m = this.files.get(id); if (!m) return ''
    this._urls = this._urls || new Map()
    if (!this._urls.has(id)) this._urls.set(id, URL.createObjectURL(new Blob([m.get('data')], { type: m.get('mime') || 'application/octet-stream' })))
    return this._urls.get(id)
  }

  // ---------- version history (periodic snapshots of a page's blocks) ----------
  blockData (m) {
    return { type: m.get('type'), text: m.get('text').toString(), checked: !!m.get('checked'), ref: m.get('ref') || '', text2: m.get('text2') ? m.get('text2').toString() : '' }
  }
  pageBlocks (pageId) { return this.blocks(pageId).toArray().map(m => this.blockData(m)) }
  history (pageId) { return this.doc.getArray('h:' + pageId) }
  snapshot (pageId, force) {
    const h = this.history(pageId)
    const json = JSON.stringify(this.pageBlocks(pageId))
    const last = h.length ? h.get(h.length - 1) : null
    if (last && last.json === json) return
    if (last && !force && Date.now() - last.at < 5 * 60 * 1000) return
    this.doc.transact(() => { h.push([{ at: Date.now(), author: this.profile.name, json }]); if (h.length > 40) h.delete(0, h.length - 40) }, LOCAL)
  }
  addBlockData (pageId, index, d) {
    const m = this.addBlock(pageId, index, d.type || 'text', d.text || '')
    this.doc.transact(() => {
      if (d.checked) m.set('checked', true)
      if (d.ref) m.set('ref', d.ref)
      if (d.type === 'columns') { const y = new Y.Text(); m.set('text2', y); if (d.text2) y.insert(0, d.text2) }
    }, LOCAL)
    return m
  }
  // restores a snapshot as a NEW page (never overwrites the current content)
  restoreSnapshot (pageId, entry) {
    const src = this.nodeData(pageId)
    const id = this.addNode({ type: 'page', parent: src.parent, title: src.title + ' ' + t('hist.copySuffix'), icon: src.icon })
    this.blocks(id).delete(0, this.blocks(id).length)
    JSON.parse(entry.json).forEach((d, i) => this.addBlockData(id, i, d))
    return id
  }

  // ---------- duplicate (page or whole subtree) ----------
  duplicateNode (id, parent, suffix) {
    const src = this.nodes.get(id); if (!src) return null
    const nid = uid()
    this.doc.transact(() => {
      const m = new Y.Map(); this.nodes.set(nid, m)
      src.forEach((v, k) => { if (k !== 'values' && k !== 'trashed') m.set(k, v) })
      const par = parent === undefined ? (src.get('parent') || null) : parent
      m.set('parent', par); m.set('title', (src.get('title') || '') + (suffix ? ' ' + suffix : ''))
      m.set('template', false); m.set('favorite', false); m.set('created', Date.now())
      if (parent === undefined) { const sib = this.children(par); m.set('order', (sib.length ? sib[sib.length - 1].order : 0) + 1000) }
      const vals = src.get('values')
      if (vals) { const nv = new Y.Map(); m.set('values', nv); vals.forEach((v, k) => nv.set(k, v)) }
      if (this.doc.share.has('b:' + id)) this.pageBlocks(id).forEach((d, i) => this.addBlockData(nid, i, d))
    }, LOCAL)
    for (const c of this.children(id)) this.duplicateNode(c.id, nid)
    if (src.get('type') === 'board') {
      this.boardTasks(id).forEach(tk => { const x = this.tasks.get(tk.id); const tid = this.addTask(nid, tk.status, tk.title); ['priority', 'assignee', 'due'].forEach(k => this.setTask(tid, k, x.get(k))) })
    }
    return nid
  }
  restoreNode (id) {
    this.setNode(id, 'trashed', false)
    const n = this.nodeData(id)
    if (n.parent && !this.isVisible(n.parent)) this.setNode(id, 'parent', null)
  }
  trashed () { return this.allNodes().filter(n => n.trashed) }
  // swap order with the previous/next sibling
  shiftNode (id, delta) {
    const n = this.nodeData(id); const sib = this.children(n.parent)
    const i = sib.findIndex(x => x.id === id); const o = sib[i + delta]
    if (!o) return
    this.doc.transact(() => { this.nodes.get(id).set('order', o.order); this.nodes.get(o.id).set('order', n.order) }, LOCAL)
  }

  // ---------- tasks ----------
  boardTasks (boardId) {
    const a = []
    this.tasks.forEach((m, id) => { if (m.get('board') === boardId && !m.get('trashed')) a.push(this.taskData(id)) })
    return a.sort((x, y) => x.order - y.order)
  }
  taskData (id) {
    const m = this.tasks.get(id)
    return { id, title: m.get('title') || '', status: m.get('status') || 'todo', priority: m.get('priority') || 'mid', assignee: m.get('assignee') || '', due: m.get('due') || '', order: m.get('order') || 0 }
  }
  addTask (boardId, status, title) {
    const id = uid()
    this.doc.transact(() => {
      const m = new Y.Map(); this.tasks.set(id, m)
      m.set('board', boardId); m.set('title', title); m.set('status', status); m.set('priority', 'mid')
      m.set('assignee', ''); m.set('due', ''); m.set('order', Date.now()); m.set('desc', new Y.Text())
    }, LOCAL)
    return id
  }
  setTask (id, k, v) { const m = this.tasks.get(id); if (m) this.doc.transact(() => m.set(k, v), LOCAL) }
  moveTask (id, status, beforeId) {
    const m = this.tasks.get(id); if (!m) return
    const col = this.boardTasks(m.get('board')).filter(t => t.status === status && t.id !== id)
    let order
    if (beforeId) {
      const i = col.findIndex(t => t.id === beforeId)
      order = i < 0 ? Date.now() : i === 0 ? col[0].order - 1000 : (col[i - 1].order + col[i].order) / 2
    } else order = col.length ? col[col.length - 1].order + 1000 : Date.now()
    this.doc.transact(() => { m.set('status', status); m.set('order', order) }, LOCAL)
  }
  taskDesc (id) {
    const m = this.tasks.get(id)
    if (!m.get('desc')) this.doc.transact(() => m.set('desc', new Y.Text()), LOCAL)
    return m.get('desc')
  }
}

// binds a <textarea> to a Y.Text (local diff -> Yjs, remote delta -> textarea keeping the caret)
function bindTextarea (ta, ytext) {
  const doc = ytext.doc
  ta.value = ytext.toString()
  const onInput = () => {
    const a = ytext.toString(); const b = ta.value
    if (a === b) return
    let s = 0; const m = Math.min(a.length, b.length)
    while (s < m && a[s] === b[s]) s++
    let ea = a.length; let eb = b.length
    while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb-- }
    doc.transact(() => { if (ea > s) ytext.delete(s, ea - s); if (eb > s) ytext.insert(s, b.slice(s, eb)) }, LOCAL)
  }
  const obs = (ev, tr) => {
    if (tr.origin === LOCAL) return
    let ss = ta.selectionStart; let se = ta.selectionEnd; let pos = 0
    for (const d of ev.delta) {
      if (d.retain) pos += d.retain
      else if (d.insert) { const n = d.insert.length; if (pos < ss) ss += n; if (pos < se) se += n; pos += n }
      else if (d.delete) { const n = d.delete; if (pos < ss) ss -= Math.min(n, ss - pos); if (pos < se) se -= Math.min(n, se - pos) }
    }
    ta.value = ytext.toString()
    if (document.activeElement === ta) ta.setSelectionRange(ss, se)
    ta.dispatchEvent(new Event('autosize'))
  }
  ta.addEventListener('input', onInput)
  ytext.observe(obs)
  ta.dispatchEvent(new Event('autosize'))
  return () => { ta.removeEventListener('input', onInput); ytext.unobserve(obs) }
}

export { decodeNbb, wrapNbb, Workspace, bindTextarea, STATUSES, PRIORITIES, uid, LOCAL }
