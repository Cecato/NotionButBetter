import * as Y from 'yjs'
import { t } from './i18n'
import { effectiveParents } from './placement'

const LOCAL = 'local-origin'
const uid = () => crypto.randomUUID().replaceAll('-', '')

const STATUSES = [
  { id: 'todo', key: 'status.todo', color: '#8b8b8b' },
  { id: 'doing', key: 'status.doing', color: '#4a9eff' },
  { id: 'review', key: 'status.review', color: '#e8a838' },
  { id: 'done', key: 'status.done', color: '#4caf7d' }
]
const PRIORITIES = [
  { id: 'low', key: 'prio.low' }, { id: 'mid', key: 'prio.mid' }, { id: 'high', key: 'prio.high' }
]

class Workspace {
  constructor (project, profile) {
    this.project = project
    this.profile = profile
    this.file = project.file
    this.doc = new Y.Doc()
    this.nodes = this.doc.getMap('nodes')
    this.tasks = this.doc.getMap('tasks')
    this.members = this.doc.getMap('members')
    this.meta = this.doc.getMap('meta')
    this.attachments = this.doc.getMap('attachments')
    this.events = new Map()
    this.pending = []
    this.status = { online: [], transfers: [], available: [], state: 'offline' }
    this.doc.on('afterTransaction', () => this.emit('change'))
    this.nodes.observeDeep(() => { this.parents = null; this.emit('tree') })
    this.members.observe(() => this.emit('members'))
    this.meta.observe(() => this.emit('meta'))
  }
  on (event, listener) {
    if (!this.events.has(event)) this.events.set(event, new Set())
    this.events.get(event).add(listener)
  }
  off (event, listener) { this.events.get(event)?.delete(listener) }
  emit (event) { for (const listener of this.events.get(event) || []) listener() }
  get name () { return this.meta.get('name') || this.project.name }
  get online () { return this.status.online }
  get lastSaved () { return this.status.lastSaved }
  get saveError () { return this.localError || this.status.saveError }
  receive (value) {
    if (value.status) { this.status = value.status; this.emit('status') }
    if (value.update) Y.applyUpdate(this.doc, value.update, 'desktop')
  }
  async init (isCreator, template) {
    const buffered = []
    let opened = false
    this.unsubscribe = window.nbb.onWorkspace(value => {
      if (value.id !== this.project.id) return
      if (opened) this.receive(value); else buffered.push(value)
    })
    try {
      this.receive(await window.nbb.open(this.project.id))
      for (const value of buffered) this.receive(value)
      opened = true
    } catch (e) { this.unsubscribe(); this.doc.destroy(); throw e }
    this.unsubscribeClosing = window.nbb.onClosing(async id => {
      if (id !== this.project.id) return
      try { await this.saveNow(); await window.nbb.finishClose(id, true) } catch (e) {
        await window.nbb.finishClose(id, false).catch(console.error)
        this.localError = e.message
        this.emit('status')
      }
    })
    this.doc.on('update', (update, origin) => {
      if (origin === 'desktop') return
      this.pending.push(update)
      this.saveNow().catch(() => {})
    })
    this.doc.transact(() => {
      this.updateProfile()
      if (isCreator && !this.meta.get('name')) {
        this.meta.set('name', this.project.name)
        this._seed(template)
      }
    }, LOCAL)
  }
  saveNow () {
    if (this.saving) return this.saving
    if (!this.pending.length) return Promise.resolve()
    this.saving = this.flush().finally(() => { this.saving = null })
    return this.saving
  }
  async flush () {
    clearTimeout(this.retry)
    while (this.pending.length) {
      const batch = Y.mergeUpdates(this.pending.splice(0))
      try { this.receive({ status: await window.nbb.update(this.project.id, batch) }) } catch (e) {
        this.pending.unshift(batch)
        this.localError = e.message
        this.emit('status')
        this.retry = setTimeout(() => this.saveNow().catch(() => {}), 3000)
        throw e
      }
      this.localError = null
      this.emit('status')
    }
  }
  updateProfile () {
    const { id, name, color } = this.profile
    const old = this.members.get(id)
    if (old?.name !== name || old?.color !== color) this.doc.transact(() => this.members.set(id, { name, color }), LOCAL)
  }
  setPage (page) {
    if (this.page === page) return
    this.page = page
    window.nbb.presence(this.project.id, page).catch(console.error)
  }
  async close () {
    await this.saveNow()
    await window.nbb.close(this.project.id)
    this.unsubscribe()
    this.unsubscribeClosing()
    this.doc.destroy()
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
    this.removeBlock(welcome, 0)
    const b = (type, key) => this.addBlock(welcome, 1e9, type, t(key))
    b('h1', 'seed.w.h1'); b('text', 'seed.w.p'); b('h2', 'seed.w.h2')
    b('bullet', 'seed.w.b1'); b('bullet', 'seed.w.b2'); b('bullet', 'seed.w.b3'); b('bullet', 'seed.w.b4')
    b('todo', 'seed.w.todo')
  }

  // ---------- tree ----------
  nodeData (id) {
    const m = this.nodes.get(id); if (!m) return null
    this.parents ||= effectiveParents(this.nodes)
    return { id, type: m.get('type'), parent: this.parents.get(id), title: m.get('title') || '', icon: m.get('icon') || '📄', order: m.get('placement')?.[1] ?? m.get('order') ?? 0, trashed: !!m.get('trashed') }
  }
  allNodes () { const a = []; this.nodes.forEach((m, id) => a.push(this.nodeData(id))); return a }
  children (parent) {
    return this.allNodes().filter(n => !n.trashed && (n.parent || null) === (parent || null)).sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1))
  }
  isVisible (id) {
    let n = this.nodeData(id)
    while (n) { if (n.trashed) return false; if (!n.parent) return true; n = this.nodeData(n.parent) }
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
      m.set('title', title ?? t({ folder: 'node.defFolder', page: 'node.defPage', board: 'node.defBoard' }[type]))
      m.set('icon', icon || defIcon); m.set('order', order)
      if (type === 'page') this.addBlock(id, 0, 'text', '')
    }, LOCAL)
    return id
  }
  setNode (id, k, v) { const m = this.nodes.get(id); if (m) this.doc.transact(() => m.set(k, v), LOCAL) }
  trashNode (id) { this.setNode(id, 'trashed', true) }
  isDescendant (id, ancestor) {
    let n = this.nodeData(id)
    while (n) { if (n.id === ancestor) return true; n = n.parent ? this.nodeData(n.parent) : null }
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
      if (i < 0) return
      const prev = pos === 'before' ? sib[i - 1] : sib[i]
      const next = pos === 'before' ? sib[i] : sib[i + 1]
      order = prev && next ? (prev.order + next.order) / 2 : prev ? prev.order + 1000 : next.order - 1000
    }
    this.doc.transact(() => this.nodes.get(id).set('placement', [parent, order]), LOCAL)
  }

  // Integrated Y.Map/Y.Text objects stay in their original Y.Array for their entire lifetime.
  blocks (pageId) { return this.doc.getArray('b:' + pageId) }
  blockItems (pageId) {
    return this.blocks(pageId).toArray().map((block, index) => ({ block, order: block.get('order') ?? index * 1024 }))
      .filter(item => !item.block.get('deleted'))
      .sort((a, b) => a.order - b.order || (a.block.get('id') < b.block.get('id') ? -1 : 1))
  }
  rank (items, index) {
    this.doc.transact(() => {
      const lower = items[index - 1]?.order
      const upper = items[index]?.order
      if (lower == null || upper == null || (lower < lower + (upper - lower) / 2 && lower + (upper - lower) / 2 < upper)) return
      items.forEach((item, position) => { item.order = position * 1024; item.block.set('order', item.order) })
    }, LOCAL)
    const prev = items[index - 1]?.order
    const next = items[index]?.order
    if (prev == null) return next == null ? 0 : next - 1024
    return next == null ? prev + 1024 : prev + (next - prev) / 2
  }
  addBlock (pageId, index, type = 'text', text = '') {
    const array = this.blocks(pageId)
    const items = this.blockItems(pageId)
    const block = new Y.Map()
    const body = new Y.Text()
    this.doc.transact(() => {
      const order = this.rank(items, Math.max(0, Math.min(index, items.length)))
      array.push([block])
      block.set('id', uid()); block.set('type', type); block.set('checked', false); block.set('text', body); block.set('order', order)
      if (text) body.insert(0, text)
    }, LOCAL)
    return block
  }
  moveBlock (pageId, block, index) {
    const items = this.blockItems(pageId)
    if (index < 0 || index >= items.length || !items.some(item => item.block === block)) return
    const without = items.filter(item => item.block !== block)
    this.doc.transact(() => block.set('order', this.rank(without, index)), LOCAL)
  }
  removeBlock (pageId, index) {
    const block = this.blockItems(pageId)[index]?.block
    if (block) this.doc.transact(() => block.set('deleted', true), LOCAL)
  }

  // ---------- tasks ----------
  boardTasks (boardId) {
    const a = []
    this.tasks.forEach((m, id) => { if (m.get('board') === boardId && !m.get('trashed')) a.push(this.taskData(id)) })
    return a.sort((x, y) => x.order - y.order || (x.id < y.id ? -1 : 1))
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

export { Workspace, bindTextarea, STATUSES, PRIORITIES, uid, LOCAL }
