// Privileged transport. This module is loaded only by the desktop service.
const Hyperswarm = require('hyperswarm')
const { VERSION } = require('../desktop/wire')
const { hash } = require('../desktop/crypto')

const MAX_PEERS = 8
function connect (session, options = {}) {
  const swarm = new Hyperswarm({ ...options, maxPeers: MAX_PEERS, maxParallel: 4 })
  swarm.on('error', error => session.error('discovery', error))
  swarm.on('connection', socket => {
    socket.on('error', error => { if (!session.closed && !socket.handshakeHash) session.error('noise', error) })
    socket.opened.then(open => {
      if (open && !socket.destroyed) session.attach(socket)
      else socket.destroy()
    }).catch(error => { session.error('noise', error); socket.destroy() })
  })
  const topic = Buffer.from(hash('nbb-secure-discovery-v' + VERSION + ':' + session.id), 'hex')
  const discovery = swarm.join(topic, { client: true, server: true })
  discovery.flushed().then(() => {
    if (!session.closed) { session.discovered = true; session.changed() }
  }).catch(error => { if (!session.closed) session.error('discovery', error) })
  return swarm
}
module.exports = { connect, MAX_PEERS }
