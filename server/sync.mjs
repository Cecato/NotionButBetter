import { indexDocument } from './document-index.mjs'
import { Hocuspocus } from '@hocuspocus/server'
import { WebSocketServer } from 'ws'
import * as Y from 'yjs'
export function attachSync(server, store, allow, who) {
  const check = (name) => {
    const [epoch, id] = name.split('/')
    if (epoch !== store.epoch || !id || !store.available(id))
      throw Error('Documento indisponível')
    return id
  }
  const hp = new Hocuspocus({
    async onAuthenticate({ documentName, context, connectionConfig }) {
      check(documentName)
      connectionConfig.readOnly = context.user.role === 'reader'
    },
    async onLoadDocument({ documentName, document }) {
      const id = check(documentName),
        { doc } = store.get(id)
      if (doc) Y.applyUpdate(document, doc)
      else {
        // Initialize once so concurrent first visitors share the same editable block.
        const group = new Y.XmlElement('blockGroup'),
          block = new Y.XmlElement('blockContainer')
        const paragraph = new Y.XmlElement('paragraph')
        block.setAttribute('id', crypto.randomUUID())
        paragraph.setAttribute('textAlignment', 'left')
        paragraph.setAttribute('textColor', 'default')
        paragraph.setAttribute('backgroundColor', 'default')
        paragraph.insert(0, [new Y.XmlText()])
        block.insert(0, [paragraph])
        group.insert(0, [block])
        document.getXmlFragment('blocks').insert(0, [group])
        store.saveDoc(id, Y.encodeStateAsUpdate(document), '')
      }
      return document
    },
    async beforeHandleMessage({ documentName }) {
      check(documentName)
    },
    async onChange({ documentName, document, context }) {
      const id = check(documentName)
      const { text, targets } = indexDocument(document)
      store.saveDoc(
        id,
        Y.encodeStateAsUpdate(document),
        text,
        targets,
        context?.user?.name,
      )
    },
  })
  const sockets = new WebSocketServer({ noServer: true })
  server.on('upgrade', (req, socket, head) => {
    const user = who(req)
    if (req.url !== '/sync' || !allow(req) || !user) {
      socket.destroy()
      return
    }
    sockets.handleUpgrade(req, socket, head, (ws) => {
      const conn = hp.handleConnection(
        ws,
        new Request('http://localhost/sync', { headers: req.headers }),
        { user },
      )
      const timer = setInterval(() => {
        if (!who(req)) ws.close(1008, 'Sessão expirada')
      }, 30000)
      ws.on('close', () => clearInterval(timer))
      ws.on('message', (bytes) => conn.handleMessage(new Uint8Array(bytes)))
      ws.on('close', (code, reason) =>
        conn.handleClose({ code, reason: reason.toString() }),
      )
      ws.on('pong', () => conn.touch())
      ws.on('error', () => ws.terminate())
    })
  })
}
