import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { Store } from '../server/store.mjs'
test('hierarquia, exclusão reversível, duplicação e reinicialização', () => {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-store-'))
  let s = new Store(dir)
  const a = s.create({ title: 'Pai' }),
    b = s.create({ parent: a, title: 'Filho' })
  assert.throws(() => s.patch(a, { parent: b }))
  s.patch(a, { trashed: 1 })
  assert.equal(s.available(b), false)
  s.patch(a, { trashed: 0 })
  const copy = s.duplicate(a)
  assert.equal(s.list().find((p) => p.parent === copy).title, 'Filho')
  s.db.close()
  s = new Store(dir)
  assert.equal(s.get(b).parent, a)
  assert.equal(s.available(b), true)
  s.db.close()
})
test('backup independente e restauração preservam arquivo, conteúdo e vínculos', () => {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-backup-')),
    s = new Store(dir),
    id = s.create({ parent: 'home', title: 'Backup' })
  s.saveDoc(id, Buffer.from([0, 0]), '')
  s.db
    .prepare('INSERT INTO files VALUES(?,?,?,?)')
    .run('f', 'teste.txt', 'text/plain', Buffer.from('atlas'))
  const path = join(dir, 'snapshot.sqlite')
  s.backup(path)
  const dest = join(dir, 'restore')
  mkdirSync(dest)
  const proc = spawnSync(
    process.execPath,
    ['scripts/restore.mjs', path, '--confirmar'],
    { env: { ...process.env, ATLAS_DATA: dest } },
  )
  assert.equal(proc.status, 0, proc.stderr.toString())
  const restored = new Store(dest)
  assert.notEqual(restored.epoch, s.epoch)
  assert.equal(restored.get(id).parent, 'home')
  assert.deepEqual(restored.get(id).doc, s.get(id).doc)
  assert.equal(
    Buffer.from(
      restored.db.prepare('SELECT bytes FROM files').get().bytes,
    ).toString(),
    'atlas',
  )
  s.db.close()
  restored.db.close()
})
