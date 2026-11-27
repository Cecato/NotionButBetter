// Separate Node process that runs the P2P network (Hyperswarm). It lives outside the renderer
// because Hyperswarm freezes the renderer's main thread when a peer connects.
const Hyperswarm = require('hyperswarm')
const crypto = require('crypto')

let swarm = null
const conns = new Map()
let nextId = 1
const send = m => { try { process.send(m) } catch {} }

function frame (type, payload) {
  const b = Buffer.alloc(5 + payload.length)
  b.writeUInt32BE(payload.length + 1, 0); b[4] = type
  Buffer.from(payload.buffer, payload.byteOffset, payload.length).copy(b, 5)
  return b
}
const write = (c, type, payload) => { try { c && c.write(frame(type, payload)) } catch {} }

process.on('message', m => {
  if (m.t === 'start') {
    swarm = new Hyperswarm()
    swarm.on('error', () => {})
    swarm.on('connection', conn => {
      const id = nextId++
      conns.set(id, conn)
      let buf = Buffer.alloc(0)
      conn.on('error', () => {})
      conn.on('close', () => { conns.delete(id); send({ t: 'close', id }) })
      conn.on('data', d => {
        buf = Buffer.concat([buf, d])
        while (buf.length >= 4) {
          const len = buf.readUInt32BE(0)
          if (buf.length < 4 + len) break
          const type = buf[4]
          const payload = Uint8Array.from(buf.subarray(5, 4 + len))
          buf = buf.subarray(4 + len)
          send({ t: 'msg', id, type, payload })
        }
      })
      send({ t: 'open', id })
    })
    const topic = crypto.createHash('sha256').update('nbb-v1:' + m.key).digest()
    const d = swarm.join(topic, { client: true, server: true })
    d.flushed().then(() => send({ t: 'ready' })).catch(() => {})
  } else if (m.t === 'to') write(conns.get(m.id), m.type, m.payload)
  else if (m.t === 'all') { for (const [id, c] of conns) if (id !== m.except) write(c, m.type, m.payload) }
  else if (m.t === 'stop') { (swarm ? swarm.destroy() : Promise.resolve()).catch(() => {}).then(() => process.exit(0)) }
})
process.on('disconnect', () => process.exit(0))
send({ t: 'hello' })
