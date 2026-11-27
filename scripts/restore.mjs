import { DatabaseSync } from 'node:sqlite'
import { resolve, join } from 'node:path'
import { copyFileSync, existsSync, renameSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { lockInstance } from '../server/instance-lock.mjs'
const src = process.argv[2],
  dir = resolve(process.env.ATLAS_DATA || 'data'),
  target = join(dir, 'atlas.sqlite')
if (!src || !process.argv.includes('--confirmar'))
  throw Error(
    'Pare o servidor. Uso: node scripts/restore.mjs backup.sqlite --confirmar',
  )
const lock = lockInstance(dir)
const temp = target + '.' + randomUUID() + '.tmp'
try {
  copyFileSync(src, temp)
  const db = new DatabaseSync(temp)
  try {
    if (
      ![1, 2, 3].includes(
        db.prepare('PRAGMA user_version').get().user_version,
      ) ||
      db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok' ||
      db.prepare('PRAGMA foreign_key_check').all().length
    )
      throw Error('Backup inválido.')
    for (const t of ['pages', 'settings', 'files', 'revisions'])
      db.prepare('SELECT * FROM ' + t + ' LIMIT 0').all()
    db.prepare("UPDATE settings SET value=? WHERE key='epoch'").run(
      randomUUID(),
    )
    db.exec('PRAGMA journal_mode=DELETE')
  } finally {
    db.close()
  }
  if (existsSync(target)) {
    const original = new DatabaseSync(target)
    try {
      original.exec(
        'PRAGMA wal_checkpoint(TRUNCATE); PRAGMA journal_mode=DELETE',
      )
      original.prepare('VACUUM INTO ?').run(target + '.before-' + Date.now())
    } finally {
      original.close()
    }
  }
  renameSync(temp, target)
  console.log('Backup restaurado. Inicie o Atlas.')
} finally {
  rmSync(temp, { force: true })
  lock.close()
}
