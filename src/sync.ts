import { Doc } from 'yjs'
import { IndexeddbPersistence } from 'y-indexeddb'
import { HocuspocusProvider } from '@hocuspocus/provider'
export function connectDocument(epoch: string, id: string) {
  const name = epoch + '/' + id,
    doc = new Doc()
  const cache = new IndexeddbPersistence('atlas/' + name, doc)
  const provider = new HocuspocusProvider({
    url:
      (location.protocol === 'https:' ? 'wss://' : 'ws://') +
      location.host +
      '/sync',
    name,
    document: doc,
    token: 'local',
  })
  return {
    doc,
    provider,
    cache,
    destroy() {
      provider.destroy()
      void cache.destroy()
      doc.destroy()
    },
  }
}
export type Session = ReturnType<typeof connectDocument>
