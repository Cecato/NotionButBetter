import { Doc, applyUpdate } from 'yjs'
import { indexDocument } from './document-index.mjs'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { seed, defaultFields, defaultViews } from './seed.mjs'
export function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status })
}
export class Store {
  constructor(directory) {
    this.dir = resolve(directory)
    mkdirSync(this.dir, { recursive: true })
    this.db = new DatabaseSync(resolve(this.dir, 'atlas.sqlite'))
    this.db.exec(
      'PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;',
    )
    const version = this.db.prepare('PRAGMA user_version').get().user_version
    if (version > 3) fail('Versão do banco incompatível.')
    if (!version)
      this.tx(() => {
        this.db
          .exec(`CREATE TABLE pages(id TEXT PRIMARY KEY,parent TEXT REFERENCES pages(id),title TEXT NOT NULL,kind TEXT NOT NULL,meta TEXT NOT NULL CHECK(json_valid(meta)),position INTEGER NOT NULL,trashed INTEGER NOT NULL DEFAULT 0,created TEXT NOT NULL,updated TEXT NOT NULL,doc BLOB,search TEXT NOT NULL DEFAULT '');
   CREATE INDEX hierarchy ON pages(parent,position);
   CREATE TABLE files(id TEXT PRIMARY KEY,name TEXT NOT NULL,mime TEXT NOT NULL,bytes BLOB NOT NULL);
   CREATE TABLE revisions(id INTEGER PRIMARY KEY,page TEXT REFERENCES pages(id),at TEXT NOT NULL,doc BLOB NOT NULL);
   CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
   PRAGMA user_version=1;`)
        this.db
          .prepare("INSERT INTO settings VALUES('epoch',?)")
          .run(randomUUID())
        seed(this)
      })
    if (version < 2)
      this.tx(() => {
        this.db
          .exec(`CREATE TABLE comments(id INTEGER PRIMARY KEY,page TEXT NOT NULL REFERENCES pages(id),author TEXT NOT NULL,body TEXT NOT NULL,at TEXT NOT NULL,resolved INTEGER NOT NULL DEFAULT 0);
   CREATE TABLE links(source TEXT NOT NULL REFERENCES pages(id),target TEXT NOT NULL REFERENCES pages(id),PRIMARY KEY(source,target));
   CREATE INDEX incoming ON links(target);
   PRAGMA user_version=2;`)
        for (const p of this.db
          .prepare('SELECT id,doc FROM pages WHERE doc IS NOT NULL')
          .all())
          this.indexSnapshot(p.id, p.doc)
      })
    if (version < 3)
      this.tx(() =>
        this.db.exec(`ALTER TABLE pages ADD COLUMN doc_author TEXT;
   ALTER TABLE revisions ADD COLUMN author TEXT;
   PRAGMA user_version=3;`),
      )
  }
  tx(f) {
    if (this.db.isTransaction) return f()
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const r = f()
      this.db.exec('COMMIT')
      return r
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }
  get epoch() {
    return this.db.prepare("SELECT value FROM settings WHERE key='epoch'").get()
      .value
  }
  list() {
    return this.db
      .prepare(
        'SELECT id,parent,title,kind,meta,position,trashed,created,updated FROM pages ORDER BY position,id',
      )
      .all()
      .map((p) => ({ ...p, meta: JSON.parse(p.meta) }))
  }
  get(id) {
    return (
      this.db.prepare('SELECT * FROM pages WHERE id=?').get(id) ||
      fail('Página não encontrada.', 404)
    )
  }
  ancestors(id) {
    const seen = new Set()
    while (id) {
      if (seen.has(id)) fail('A hierarquia contém um ciclo.')
      seen.add(id)
      id = this.get(id).parent
    }
    return seen
  }
  available(id) {
    for (const a of this.ancestors(id)) if (this.get(a).trashed) return false
    return true
  }
  create({
    id = randomUUID(),
    title = 'Sem título',
    parent = null,
    kind = 'page',
    meta = {},
  }) {
    if (!['database', 'page'].includes(kind) || typeof title !== 'string')
      fail('Página inválida.')
    if (parent && !this.available(parent)) fail('Destino na lixeira.')
    const now = new Date().toISOString()
    this.db
      .prepare(
        'INSERT INTO pages(id,parent,title,kind,meta,position,created,updated) VALUES(?,?,?,?,?,(SELECT coalesce(max(position),0)+1 FROM pages),?,?)',
      )
      .run(
        id,
        parent,
        title,
        kind,
        JSON.stringify(
          kind === 'database'
            ? { fields: defaultFields, views: defaultViews, ...meta }
            : meta,
        ),
        now,
        now,
      )
    return id
  }
  patch(id, patch) {
    const p = this.get(id),
      m = JSON.parse(p.meta)
    if (patch.expected)
      for (const key of Object.keys(patch.expected)) {
        if (JSON.stringify(m[key]) !== JSON.stringify(patch.expected[key]))
          fail(
            'Outra sessão alterou esta configuração. Reabra o formulário.',
            409,
          )
      }
    if (
      'parent' in patch &&
      patch.parent &&
      (this.ancestors(patch.parent).has(id) || !this.available(patch.parent))
    )
      fail('Destino inválido.')
    const parent = 'parent' in patch ? patch.parent : p.parent
    const meta = { ...m, ...patch.meta }
    if (patch.meta?.values) meta.values = { ...m.values, ...patch.meta.values }
    if (patch.meta?.values && parent) {
      const schema = JSON.parse(this.get(parent).meta).fields || []
      for (const field of schema.filter((f) => f.type === 'relation')) {
        const target = patch.meta.values[field.id]
        if (target && !this.available(target))
          fail('A página relacionada não está disponível.')
      }
    }
    if (
      p.kind === 'database' &&
      (!Array.isArray(meta.fields) ||
        !Array.isArray(meta.views) ||
        !meta.views.length)
    )
      fail('Esquema inválido.')
    if (patch.title != null && typeof patch.title !== 'string')
      fail('Título inválido.')
    this.db
      .prepare(
        'UPDATE pages SET parent=?,title=?,meta=?,position=?,trashed=?,updated=? WHERE id=?',
      )
      .run(
        parent,
        patch.title ?? p.title,
        JSON.stringify(meta),
        patch.position ?? p.position,
        'trashed' in patch ? Number(!!patch.trashed) : p.trashed,
        new Date().toISOString(),
        id,
      )
  }
  duplicate(id) {
    return this.tx(() => {
      const pages = this.list()
      const copy = (source, parent, root) => {
        const p = this.get(source),
          meta = JSON.parse(p.meta)
        delete meta.favorite
        const next = this.create({
          parent,
          title: p.title + (root ? ' (cópia)' : ''),
          kind: p.kind,
          meta,
        })
        this.db
          .prepare('UPDATE pages SET doc=?, search=? WHERE id=?')
          .run(p.doc, p.search, next)
        if (p.doc) this.indexSnapshot(next, p.doc)
        for (const child of pages.filter(
          (x) => x.parent === source && !x.trashed,
        ))
          copy(child.id, next, false)
        return next
      }
      return copy(id, this.get(id).parent, true)
    })
  }
  indexSnapshot(id, bytes) {
    const doc = new Doc()
    try {
      applyUpdate(doc, bytes)
      const { text, targets } = indexDocument(doc)
      this.db.prepare('UPDATE pages SET search=? WHERE id=?').run(text, id)
      const add = this.db.prepare(
        'INSERT OR IGNORE INTO links SELECT ?,id FROM pages WHERE id=?',
      )
      for (const target of targets) add.run(id, target)
    } finally {
      doc.destroy()
    }
  }
  saveDoc(id, bytes, index, targets = [], author = null) {
    const now = new Date().toISOString()
    this.tx(() => {
      const last = this.db
        .prepare(
          'SELECT at FROM revisions WHERE page=? ORDER BY id DESC LIMIT 1',
        )
        .get(id)
      const old = this.get(id)
      if (old.doc && (!last || Date.now() - Date.parse(last.at) > 60000))
        this.db
          .prepare('INSERT INTO revisions(page,at,doc,author) VALUES(?,?,?,?)')
          .run(id, now, old.doc, old.doc_author)
      this.db
        .prepare(
          'UPDATE pages SET doc=?, search=?, updated=?, doc_author=? WHERE id=?',
        )
        .run(bytes, index, now, author, id)
      this.db.prepare('DELETE FROM links WHERE source=?').run(id)
      const add = this.db.prepare(
        'INSERT OR IGNORE INTO links SELECT ?,id FROM pages WHERE id=?',
      )
      for (const target of targets) add.run(id, target)
    })
  }
  backup(path) {
    this.db.prepare('VACUUM INTO ?').run(path)
  }
}
