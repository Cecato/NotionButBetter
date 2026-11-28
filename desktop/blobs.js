const fs = require('node:fs')
const path = require('node:path')
const { bytes, hex, hash, seal, unseal } = require('./crypto')
const { atomic, readBounded, MAX_BLOB, MAX_BLOBS } = require('./storage')

const CHUNK = 64 * 1024
const RECORD = CHUNK + 28
const MAX_FILES = 256
function fileName (name) {
  if (typeof name !== 'string') throw new Error('Invalid filename')
  const clean = name.replace(/[\p{C}<>:"/\\|?*]/gu, '_').replace(/[. ]+$/u, '').trim().slice(0, 160)
  if (!clean || /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(clean)) return 'attachment'
  return clean
}
function validAttachment (value) {
  return value && hex(value.hash) && Number.isInteger(value.size) && value.size > 0 && value.size <= MAX_BLOB &&
    typeof value.name === 'string' && value.name.length <= 160 && fileName(value.name) === value.name &&
    (value.page === null || (typeof value.page === 'string' && /^[a-f0-9]{12,32}$/.test(value.page))) &&
    (value.mime === undefined || (typeof value.mime === 'string' && /^[a-z\d.+-]{1,95}\/[a-z\d.+-]{1,95}$/i.test(value.mime)))
}
const encryptedSize = size => size + Math.ceil(size / CHUNK) * 28

class Blobs {
  constructor (dir, key) { this.dir = dir; this.key = key }
  path (id, partial = false) {
    if (!hex(id)) throw new Error('Invalid attachment hash')
    return path.join(this.dir, id + (partial ? '.part' : '.blob'))
  }
  aad (id, offset) { return Buffer.from('nbb-blob-v2:' + id + ':' + offset) }
  quarantine (id, partial) {
    const file = this.path(id, partial)
    fs.renameSync(file, file + '.corrupt-' + bytes(6).toString('hex'))
  }
  decode (id, encoded) {
    if (!encoded.length || encoded.length > encryptedSize(MAX_BLOB)) throw new Error('Invalid encrypted attachment size')
    const output = []
    for (let n = 0; n * RECORD < encoded.length; n++) {
      output.push(unseal(this.key, encoded.subarray(n * RECORD, (n + 1) * RECORD), this.aad(id, n * CHUNK)))
    }
    return Buffer.concat(output)
  }
  get (id) {
    try {
      const data = this.decode(id, readBounded(this.path(id), encryptedSize(MAX_BLOB)))
      if (hash(data) !== id) throw new Error('Attachment integrity check failed')
      return data
    } catch (e) { if (e.code === 'ENOENT') return null; throw e }
  }
  has (id) { return fs.existsSync(this.path(id)) }
  readChunk (id, size, offset) {
    const file = this.path(id)
    let fd
    try {
      fd = fs.openSync(file, 'r')
      if (fs.fstatSync(fd).size !== encryptedSize(size)) throw new Error('Attachment length differs from metadata')
      const buffer = Buffer.alloc(Math.min(CHUNK, size - offset) + 28)
      if (fs.readSync(fd, buffer, 0, buffer.length, offset / CHUNK * RECORD) !== buffer.length) throw new Error('Missing attachment chunk')
      return unseal(this.key, buffer, this.aad(id, offset))
    } catch (e) {
      if (e.code === 'ENOENT') return null
      throw e
    } finally { if (fd !== undefined) fs.closeSync(fd) }
  }
  quota (next, id) {
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 })
    const names = fs.readdirSync(this.dir).filter(n => /^[a-f0-9]{64}\.(blob|part)$/.test(n) && !n.startsWith(id))
    const occupied = new Set(names.map(n => n.slice(0, 64)))
    const total = names.reduce((sum, n) => sum + fs.statSync(path.join(this.dir, n)).size, encryptedSize(next))
    if (occupied.size >= MAX_FILES || total > MAX_BLOBS + MAX_FILES * 28 + Math.ceil(MAX_BLOBS / CHUNK) * 28) throw new Error('Project attachment quota exceeded')
  }
  put (data) {
    if (!data.length || data.length > MAX_BLOB) throw new Error('Attachment must be between 1 byte and 16 MiB')
    const id = hash(data)
    if (this.has(id)) {
      try { if (this.get(id)) return id } catch (e) { this.quarantine(id, false) }
    }
    this.quota(data.length, id)
    const chunks = []
    for (let offset = 0; offset < data.length; offset += CHUNK) chunks.push(seal(this.key, data.subarray(offset, offset + CHUNK), this.aad(id, offset)))
    atomic(this.path(id), Buffer.concat(chunks))
    return id
  }
  progress (id) {
    try {
      const size = fs.statSync(this.path(id, true)).size
      if (size >= encryptedSize(MAX_BLOB)) throw new Error('Invalid partial attachment length')
      return Math.floor(size / RECORD) * CHUNK
    } catch (e) { if (e.code === 'ENOENT') return 0; throw e }
  }
  append (id, size, offset, chunk) {
    if (!hex(id) || !Number.isInteger(size) || size < 1 || size > MAX_BLOB || !Number.isInteger(offset) ||
        offset < 0 || offset >= size || offset % CHUNK || chunk.length !== Math.min(CHUNK, size - offset)) throw new Error('Invalid attachment chunk')
    if (this.progress(id) !== offset) throw new Error('Unexpected attachment offset')
    const file = this.path(id, true)
    if (offset + chunk.length === size) {
      let prior
      try {
        prior = offset ? this.decode(id, readBounded(file, encryptedSize(MAX_BLOB)).subarray(0, offset / CHUNK * RECORD)) : Buffer.alloc(0)
        const data = Buffer.concat([prior, chunk])
        if (hash(data) !== id) throw new Error('Attachment integrity check failed')
        this.put(data)
      } catch (e) {
        if (fs.existsSync(file)) this.quarantine(id, true)
        throw e
      }
      try { fs.unlinkSync(file) } catch (e) { if (e.code !== 'ENOENT') throw e }
    } else {
      this.quota(offset + chunk.length, id)
      const fd = fs.openSync(file, fs.constants.O_CREAT | fs.constants.O_RDWR, 0o600)
      try {
        // A killed process may leave an incomplete encrypted record. Resume from its start.
        const boundary = offset / CHUNK * RECORD
        if (fs.fstatSync(fd).size !== boundary) fs.ftruncateSync(fd, boundary)
        const record = seal(this.key, chunk, this.aad(id, offset))
        let written = 0
        while (written < record.length) {
          const count = fs.writeSync(fd, record, written, record.length - written, boundary + written)
          if (!count) throw new Error('Incomplete attachment write')
          written += count
        }
        fs.fsyncSync(fd)
      } finally { fs.closeSync(fd) }
    }
  }
}
module.exports = { Blobs, CHUNK, MAX_FILES, fileName, validAttachment }
