import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Store } from '../server/store.mjs'
import { importWorkspace } from '../server/import.mjs'
import { lockInstance } from '../server/instance-lock.mjs'
test('falha no meio de importação reverte páginas e anexos', () => {
  const s = new Store(mkdtempSync(join(tmpdir(), 'atlas-atomic-'))),
    id = randomUUID()
  try {
    assert.throws(() =>
      importWorkspace(s, {
        pages: [{ id, parent: 'home', title: 'A', doc: 'invalid' }],
        files: [{ id: randomUUID(), name: 'nota.txt', data: 'QUJD' }],
      }),
    )
    assert.equal(
      s.list().some((p) => p.id === id),
      false,
    )
    assert.equal(s.db.prepare('SELECT count(*) n FROM files').get().n, 0)
  } finally {
    s.db.close()
  }
})
test('instância em uso impede substituição do banco', () => {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-lock-')),
    first = lockInstance(dir)
  assert.throws(() => lockInstance(dir))
  first.close()
  lockInstance(dir).close()
})
test('migração de base v1 mantém páginas e cria as tabelas de colaboração', () => {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-migration-'))
  let s = new Store(dir)
  const id = s.create({ title: 'Página legada' })
  s.db.exec(
    'DROP TABLE links; DROP TABLE comments; ALTER TABLE pages DROP COLUMN doc_author; ALTER TABLE revisions DROP COLUMN author; PRAGMA user_version=1',
  )
  s.db.close()
  s = new Store(dir)
  try {
    assert.equal(s.get(id).title, 'Página legada')
    assert.equal(s.db.prepare('PRAGMA user_version').get().user_version, 3)
    assert.deepEqual(s.db.prepare('SELECT * FROM comments').all(), [])
  } finally {
    s.db.close()
  }
})
