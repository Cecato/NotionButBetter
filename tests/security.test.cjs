const { test } = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { once } = require('node:events')
const { identity, bytes, sign } = require('../desktop/crypto')
const { Authority, parseInvite, LEASE_MS } = require('../desktop/authority')
const { Framed, frame, TYPE, FRAME_MAX, VERSION } = require('../desktop/wire')
const { root, makeSession, pair, seed, edit, waitFor } = require('./helpers.cjs')

test('signed invites expire, are single-device-use, revocable, and persist before admission', t => {
  let now = 1_000_000
  const owner = identity()
  const project = bytes().toString('hex')
  let state
  const authority = new Authority(owner, project, owner.id, null, next => { state = next }, () => now)
  const first = identity()
  const second = identity()
  const code = authority.issue(1)
  const invite = parseInvite(code, now)
  const tampered = { ...invite, body: [invite.body[0], invite.body[1], bytes().toString('hex'), invite.body[3]] }
  assert.throws(() => authority.admit(first.id, tampered), /Invalid invitation/)
  authority.admit(first.id, invite)
  assert.equal(state.roster.body[4].includes(first.id), true)
  authority.admit(first.id, invite)
  assert.throws(() => authority.admit(second.id, invite), /unavailable/)
  const revoked = parseInvite(authority.issue(1), now)
  authority.revokeInvite(authority.summary().invites[0].id)
  assert.throws(() => authority.admit(second.id, revoked), /unavailable/)
  now += 60_000
  assert.throws(() => parseInvite(code, now), /expired/)
  assert.throws(() => authority.admit(first.id, invite), /expired/)
  assert.deepEqual(authority.summary().audit.map(event => event.action), ['invite', 'admit', 'invite', 'revoke-invite'])
})

test('lease expiry and stale roster replay cannot restore a removed device after a newer version', () => {
  let now = 1_000_000
  const owner = identity()
  const editor = identity()
  const project = bytes().toString('hex')
  const authority = new Authority(owner, project, owner.id, null, () => {}, () => now)
  authority.admit(editor.id, parseInvite(authority.issue(30), now))
  const previous = authority.roster
  const remote = new Authority(editor, project, owner.id, null, () => {}, () => now)
  remote.adopt(previous)
  assert.equal(remote.allowed(editor.id), true)
  authority.remove(editor.id)
  remote.adopt(authority.roster)
  assert.equal(remote.adopt(previous), false)
  assert.equal(remote.allowed(editor.id), false)
  now += LEASE_MS
  assert.equal(remote.allowed(owner.id), false)
})

test('unknown and forged peers receive neither state vectors, documents, presence, nor blobs', async t => {
  const folder = root(t)
  const owner = identity()
  const id = bytes().toString('hex')
  const active = makeSession(path.join(folder, 'owner'), id, owner, owner.id)
  t.after(() => active.close())
  edit(active, seed)
  for (const spoof of [false, true]) {
    const intruder = identity()
    const authorized = identity()
    active.authority.admit(authorized.id, parseInvite(active.authority.issue(5)))
    const [real, fake] = pair()
    const seen = []
    const wire = new Framed(fake, (type, body) => {
      seen.push(type)
      if (type === TYPE.HELLO) {
        const hello = JSON.parse(body)
        const claimed = [VERSION, id, spoof ? authorized.id : intruder.id, bytes().toString('hex')]
        wire.send(TYPE.HELLO, claimed)
        wire.send(TYPE.PROOF, sign(intruder, 'session', [real.handshakeHash.toString('hex'), claimed, hello]))
        if (!spoof) wire.send(TYPE.VECTOR, Buffer.from([0]))
      }
    }, e => assert.fail(e))
    const closed = once(fake, 'close')
    active.attach(real)
    await closed
    assert.deepEqual(seen, [TYPE.HELLO, TYPE.PROOF])
  }
})

test('fragmented valid frames are accepted; oversized, zero, and unknown frames are rejected', async () => {
  const [real, sender] = pair()
  const data = []
  let lastError
  new Framed(real, (type, body) => data.push([type, body.toString()]), error => { lastError = error })
  const packet = frame(TYPE.PRESENCE, Buffer.from('valid frame'))
  for (const byte of packet) sender.write(Buffer.from([byte]))
  await waitFor(() => data.length === 1, 'valid fragmented frame')
  assert.deepEqual(data[0], [TYPE.PRESENCE, 'valid frame'])
  const oversized = Buffer.alloc(4)
  oversized.writeUInt32BE(FRAME_MAX + 1)
  sender.write(oversized)
  await waitFor(() => lastError, 'oversized frame')
  assert.match(lastError.message, /Invalid frame length/)
  for (const payload of [Buffer.from([0, 0, 0, 0]), Buffer.from([0, 0, 0, 1, 255])]) {
    let error
    const [a, b] = pair()
    new Framed(a, () => assert.fail('bad frame accepted'), e => { error = e })
    b.write(payload)
    await waitFor(() => error, 'invalid frame rejected')
  }
})

test('an application proof from a different Noise session is rejected', async t => {
  const folder = root(t)
  const owner = identity(), editor = identity()
  const id = bytes().toString('hex')
  const active = makeSession(folder, id, owner, owner.id)
  t.after(() => active.close())
  active.authority.admit(editor.id, parseInvite(active.authority.issue(5)))
  const staleBinding = bytes(64).toString('hex')
  const [real, fake] = pair()
  const seen = []
  const wire = new Framed(fake, (type, body) => {
    seen.push(type)
    if (type !== TYPE.HELLO) return
    const hello = JSON.parse(body)
    const remote = [VERSION, id, editor.id, bytes().toString('hex')]
    wire.send(TYPE.HELLO, remote)
    wire.send(TYPE.PROOF, sign(editor, 'session', [staleBinding, remote, hello]))
  }, error => assert.fail(error))
  const closed = once(fake, 'close')
  active.attach(real)
  await closed
  assert.deepEqual(seen, [TYPE.HELLO, TYPE.PROOF])
  assert.match(active.lastError, /Invalid peer proof/)
})

test('malformed and structurally invalid updates cannot mutate a committed replica', t => {
  const Y = require('yjs')
  const owner = identity()
  const id = bytes().toString('hex')
  const active = makeSession(root(t), id, owner, owner.id)
  t.after(() => active.close())
  edit(active, seed)
  const before = active.store.load()
  assert.throws(() => active.apply(Buffer.from([255, 255, 255])))
  const malformed = new Y.Doc()
  malformed.getMap('unknown').set('key', 'value')
  assert.throws(() => active.apply(Y.encodeStateAsUpdate(malformed)), /Unknown document collection/)
  malformed.destroy()
  assert.deepEqual(active.store.load(), before)
})
