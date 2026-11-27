import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { createHash, randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { HocuspocusProvider } from '@hocuspocus/provider'
import * as Y from 'yjs'
test('identidade e permissões em HTTP e WebSocket', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-roles-')),
    users = join(dir, 'users.json'),
    keys = {}
  writeFileSync(
    users,
    JSON.stringify(
      ['admin', 'editor', 'reader'].map((role) => {
        keys[role] = randomBytes(32).toString('hex')
        return {
          name: role,
          role,
          hash: createHash('sha256').update(keys[role]).digest('hex'),
        }
      }),
    ),
  )
  const proc = spawn(process.execPath, ['server/main.mjs'], {
    env: { ...process.env, ATLAS_DATA: dir, ATLAS_USERS: users, PORT: '4389' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  t.after(() => proc.kill())
  await once(proc.stdout, 'data')
  const url = 'http://127.0.0.1:4389'
  assert.equal((await fetch(url + '/api/state')).status, 401)
  for (const role of Object.keys(keys)) {
    const login = await fetch(url + '/entrar', {
      method: 'POST',
      body: new URLSearchParams({ key: keys[role] }),
      redirect: 'manual',
    })
    const cookie = login.headers.get('set-cookie').split(';')[0],
      headers = { Cookie: cookie, 'Content-Type': 'application/json' }
    const state = await (await fetch(url + '/api/state', { headers })).json()
    assert.equal(state.user.role, role)
    const add = await fetch(url + '/api/pages', {
      method: 'POST',
      headers,
      body: '{"title":"Teste"}',
    })
    assert.equal(add.status, role === 'reader' ? 403 : 201)
    const backup = await fetch(url + '/api/backup', { headers })
    assert.equal(backup.status, role === 'admin' ? 200 : 403)
    await backup.arrayBuffer()
    class Socket extends WebSocket {
      constructor(address) {
        super(address, { headers: { Cookie: cookie } })
      }
    }
    const { HocuspocusProviderWebsocket } = await import('@hocuspocus/provider')
    const transport = new HocuspocusProviderWebsocket({
      url: url.replace('http', 'ws') + '/sync',
      WebSocketPolyfill: Socket,
    })
    const doc = new Y.Doc()
    let scope
    const provider = new HocuspocusProvider({
      document: doc,
      websocketProvider: transport,
      name: state.epoch + '/home',
      token: 'local',
      onAuthenticated: ({ scope: s }) => {
        scope = s
      },
    })
    provider.attach()
    try {
      await Promise.race([
        new Promise((r) => provider.on('synced', r)),
        new Promise((_, reject) => {
          setTimeout(
            () => reject(Error('Tempo de sincronização excedido')),
            6000,
          ).unref()
        }),
      ])
      assert.equal(scope, role === 'reader' ? 'readonly' : 'read-write')
    } finally {
      provider.destroy()
      transport.destroy()
      doc.destroy()
    }
  }
})
