// Workspace: Yjs (CRDT) + persistência em disco + sync P2P via Hyperswarm (sem servidor próprio)
import * as Y from 'yjs'
import * as awarenessProtocol from 'y-protocols/awareness'
import { fork } from 'child_process'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { EventEmitter } from 'events'

const LOCAL = 'local-origin'
const MAGIC = Buffer.from('NBB1')
function wrapNbb (name, key, update) {
  const header = Buffer.from(JSON.stringify({ v: 1, app: 'notionbutbetter', name, key, saved: new Date().toISOString() }))
  const len = Buffer.alloc(4); len.writeUInt32BE(header.length)
  return Buffer.concat([MAGIC, len, header, Buffer.from(update)])
}
function encodeNbb (ws) { return wrapNbb(ws.name, ws.project.key, Y.encodeStateAsUpdate(ws.doc)) }
function decodeNbb (buf) {
  if (buf.length < 8 || !buf.subarray(0, 4).equals(MAGIC)) throw new Error('Arquivo inválido (não é um .nbb)')
  const hl = buf.readUInt32BE(4)
  const header = JSON.parse(buf.subarray(8, 8 + hl).toString('utf8'))
  return { header, update: new Uint8Array(buf.subarray(8 + hl)) }
}
const uid = () => crypto.randomBytes(6).toString('hex')

const STATUSES = [
  { id: 'todo', label: 'A fazer', color: '#8b8b8b' },
  { id: 'doing', label: 'Em progresso', color: '#4a9eff' },
  { id: 'review', label: 'Revisão', color: '#e8a838' },
  { id: 'done', label: 'Feito', color: '#4caf7d' }
]
const PRIORITIES = [
  { id: 'low', label: 'Baixa' }, { id: 'mid', label: 'Média' }, { id: 'high', label: 'Alta' }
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

  _seed (template = 'default') {
    const f = (t, i, parent = null) => this.addNode({ type: 'folder', parent, title: t, icon: i })
    const pg = (t, i, parent = null) => this.addNode({ type: 'page', parent, title: t, icon: i })
    const board = (t = 'Tarefas', i = '✅', parent = null) => this.addNode({ type: 'board', parent, title: t, icon: i })
    if (template === 'blank') { pg('Primeira página', '📄'); return }
    const welcome = pg('Bem-vindo', '👋')
    if (template === 'gamedev') {
      const gd = f('Game Design', '🎮'); const art = f('Arte', '🎨'); const code = f('Código', '💻'); f('Áudio', '🔊')
      board()
      pg('Game Design Document', '📜', gd); pg('Mecânicas', '⚙️', gd); pg('Referências', '🖼️', art); pg('Arquitetura', '🧩', code)
    } else {
      const docs = f('Documentos', '📚'); f('Projetos', '🚀')
      board()
      pg('Notas', '📝', docs); pg('Reuniões', '🗓️', docs)
    }
    const arr = this.blocks(welcome)
    arr.delete(0, arr.length)
    const b = (t, x) => this.addBlock(welcome, 1e9, t, x)
    b('h1', 'Bem-vindo ao seu projeto 🚀')
    b('text', 'Tudo aqui é editado em tempo real por quem entrar com o código de convite — sem servidor.')
    b('h2', 'Como usar')
    b('bullet', 'Crie pastas e páginas na barra lateral (botão + ou clique direito). Arraste para reorganizar.')
    b('bullet', 'Clique no ícone de qualquer item para trocá-lo.')
    b('bullet', 'Atalhos de markdown: # título, - lista, [] tarefa, > citação, ``` código.')
    b('bullet', 'Abra o quadro "Tarefas" para o gerenciador de tarefas (kanban).')
    b('todo', 'Convidar o pessoal com o botão "Convidar" lá em cima')
  }

  // ---------- persistência (arquivo .nbb único = backup + sync por pasta) ----------
  encode () { return encodeNbb(this) }
  _hash (buf) { return crypto.createHash('sha1').update(buf).digest('hex') }
  // lê o arquivo do disco e mescla no doc (CRDT: nunca perde nada)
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
    if (this.loadError) return // nunca sobrescrever um arquivo que não conseguimos ler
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
  // mescla um .nbb vindo de fora (backup de um amigo, etc.)
  importBuffer (buf) {
    const { header, update } = decodeNbb(buf)
    if (header.key && header.key !== this.project.key) throw new Error('Este arquivo é de OUTRO projeto (código diferente).')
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

  // ---------- rede P2P (processo Node separado: netproc.js) ----------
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
  // chame depois de mudar nome/cor do perfil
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

  // ---------- árvore ----------
  nodeData (id) {
    const m = this.nodes.get(id); if (!m) return null
    return { id, type: m.get('type'), parent: m.get('parent') || null, title: m.get('title') || '', icon: m.get('icon') || '📄', order: m.get('order') || 0, trashed: !!m.get('trashed') }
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
    const defIcon = { folder: '📁', page: '📄', board: '✅' }[type]
    this.doc.transact(() => {
      const m = new Y.Map()
      this.nodes.set(id, m)
      m.set('type', type); m.set('parent', parent || null)
      m.set('title', title ?? ({ folder: 'Nova pasta', page: 'Nova página', board: 'Tarefas' }[type]))
      m.set('icon', icon || defIcon); m.set('order', order)
      if (type === 'page') this.addBlock(id, 0, 'text', '')
    }, LOCAL)
    return id
  }
  setNode (id, k, v) { const m = this.nodes.get(id); if (m) this.doc.transact(() => m.set(k, v), LOCAL) }
  trashNode (id) { this.setNode(id, 'trashed', true) }
  isDescendant (id, ancestor) {
    let n = this.nodeData(id); let g = 0
    while (n && g++ < 100) { if (n.id === ancestor) return true; n = n.parent ? this.nodeData(n.parent) : null }
    return false
  }
  // pos: 'inside' | 'before' | 'after' relativo ao target
  moveNode (id, targetId, pos) {
    const target = targetId ? this.nodeData(targetId) : null
    if (targetId && (!target || id === targetId || this.isDescendant(targetId, id))) return
    let parent, order
    if (!targetId) { // soltar no vazio = raiz, no fim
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

  // ---------- blocos ----------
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

  // ---------- tarefas ----------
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

// liga um <textarea> a um Y.Text (diff local -> Yjs, delta remoto -> textarea preservando o cursor)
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
