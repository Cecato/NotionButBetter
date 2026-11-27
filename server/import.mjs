import { Doc, applyUpdate } from 'yjs'
import { fail } from './store.mjs'
import { indexDocument } from './document-index.mjs'
export function importWorkspace(store, { pages, files }) {
  if (!Array.isArray(pages) || !pages.length || !Array.isArray(files))
    fail('Pacote inválido.')
  const uuid = (id) => {
    if (!/^[a-f0-9-]{36}$/i.test(id)) fail('Identificador inválido.')
  }
  return store.tx(() => {
    for (const file of files) {
      uuid(file.id)
      const ext = file.name.split('.').pop().toLowerCase()
      const mime =
        {
          png: 'image/png',
          jpg: 'image/jpeg',
          jpeg: 'image/jpeg',
          gif: 'image/gif',
          webp: 'image/webp',
          mp4: 'video/mp4',
          mp3: 'audio/mpeg',
        }[ext] || 'application/octet-stream'
      store.db
        .prepare('INSERT INTO files VALUES(?,?,?,?)')
        .run(file.id, file.name, mime, Buffer.from(file.data, 'base64'))
    }
    for (const p of pages) {
      uuid(p.id)
      store.create({ id: p.id, parent: p.parent, title: p.title })
    }
    for (const p of pages) {
      const doc = new Doc()
      try {
        const bytes = Buffer.from(p.doc, 'base64')
        applyUpdate(doc, bytes)
        const { text, targets } = indexDocument(doc)
        store.saveDoc(p.id, bytes, text, targets)
      } finally {
        doc.destroy()
      }
    }
  })
}
