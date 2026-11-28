const crypto = require('node:crypto')

const bytes = (n = 32) => crypto.randomBytes(n)
const hex = (value, size = 32) => typeof value === 'string' && value.length === size * 2 && /^[a-f0-9]+$/.test(value)
const hash = value => crypto.createHash('sha256').update(value).digest('hex')
const publicId = key => key.export({ type: 'spki', format: 'der' }).subarray(-32).toString('hex')
const publicKey = id => {
  if (!hex(id)) throw new Error('Invalid device key')
  return crypto.createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(id, 'hex')]), type: 'spki', format: 'der' })
}
const payload = (domain, value) => Buffer.from(JSON.stringify(['nbb-secure-v2', domain, value]))
const sign = (identity, domain, value) => crypto.sign(null, payload(domain, value), identity.privateKey).toString('hex')
const verify = (id, domain, value, sig) => hex(id) && hex(sig, 64) && crypto.verify(null, payload(domain, value), publicKey(id), Buffer.from(sig, 'hex'))
function identity (pem) {
  const privateKey = pem ? crypto.createPrivateKey(pem) : crypto.generateKeyPairSync('ed25519').privateKey
  if (privateKey.asymmetricKeyType !== 'ed25519') throw new Error('Invalid device identity')
  return { id: publicId(crypto.createPublicKey(privateKey)), privateKey }
}
function seal (key, plain, aad) {
  const nonce = bytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce)
  cipher.setAAD(aad)
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()])
  return Buffer.concat([nonce, cipher.getAuthTag(), encrypted])
}
function unseal (key, data, aad) {
  if (data.length < 28) throw new Error('Truncated encrypted data')
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, data.subarray(0, 12))
  decipher.setAAD(aad)
  decipher.setAuthTag(data.subarray(12, 28))
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()])
}
module.exports = { bytes, hex, hash, identity, sign, verify, seal, unseal }
