const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { Duplex } = require('node:stream')
const { setTimeout: delay } = require('node:timers/promises')
const Y = require('yjs')
const { ProjectStore } = require('../desktop/storage')
const { Session } = require('../desktop/session')
const { bytes } = require('../desktop/crypto')

const PAGE = '1'.repeat(12)
const PAGE_2 = '2'.repeat(12)
const TASK = '3'.repeat(12)
const PROFILE = { name: 'Tester', color: '#abcdef' }
const root = t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nbb-tests-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}
function makeSession (dir, id, device, owner, ticket, opts = {}) {
  const store = new ProjectStore(dir, id, opts.key || bytes())
  const data = fs.existsSync(store.file) ? store.load() : null
  return new Session({ id, name: 'Shared', device, owner, ticket, store, data, profile: { ...PROFILE, id: device.id },
    transport: () => {}, ...opts })
}
function seed (doc) {
  for (const id of [PAGE, PAGE_2]) {
    const node = new Y.Map()
    doc.getMap('nodes').set(id, node)
    node.set('type', 'page'); node.set('title', 'Page ' + id[0]); node.set('icon', '📄'); node.set('parent', null); node.set('order', 1024)
  }
  const block = new Y.Map()
  const text = new Y.Text('base')
  doc.getArray('b:' + PAGE).push([block])
  block.set('id', '4'.repeat(12)); block.set('type', 'text'); block.set('text', text)
  const task = new Y.Map()
  doc.getMap('tasks').set(TASK, task)
  task.set('board', PAGE); task.set('title', 'Task'); task.set('status', 'todo'); task.set('priority', 'mid')
  task.set('desc', new Y.Text('Describe')); task.set('assignee', ''); task.set('due', ''); task.set('order', 1)
  doc.getMap('meta').set('name', 'Test project')
}
function edit (session, mutate) {
  const clone = new Y.Doc()
  try {
    Y.applyUpdate(clone, session.snapshot)
    const vector = Y.encodeStateVector(clone)
    clone.transact(() => mutate(clone))
    session.apply(Y.encodeStateAsUpdate(clone, vector))
  } finally { clone.destroy() }
}

function pair ({ cut } = {}) {
  let transmitted = 0
  class Socket extends Duplex {
    _read () {}
    _write (chunk, _encoding, callback) {
      if (this.other.destroyed) return callback()
      this.other.push(Buffer.from(chunk))
      callback()
      if (cut && ++transmitted === cut) { this.destroy(); this.other.destroy() }
    }
    _destroy (error, callback) {
      if (!this.other.destroyed) this.other.destroy()
      callback(error)
    }
  }
  const left = new Socket()
  const right = new Socket()
  left.other = right
  right.other = left
  left.handshakeHash = right.handshakeHash = bytes(64)
  return [left, right]
}
async function waitFor (predicate, message, timeout = 10_000) {
  const until = Date.now() + timeout
  for (;;) {
    const result = await predicate()
    if (result) return result
    if (Date.now() > until) throw new Error('Timed out: ' + message)
    await delay(30)
  }
}
module.exports = { root, makeSession, seed, edit, pair, waitFor, PAGE, PAGE_2, TASK }
