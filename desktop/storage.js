const fs = require('node:fs')
const path = require('node:path')
const { scrypt } = require('node:crypto')
const { promisify } = require('node:util')
const { bytes, hex, hash, identity, seal, unseal } = require('./crypto')

const MAX_UPDATE = 16 * 1024 * 1024
const MAX_PROJECT = 24 * 1024 * 1024
const MAX_BLOB = 16 * 1024 * 1024
const MAX_BLOBS = 64 * 1024 * 1024
const MAX_BACKUP = 120 * 1024 * 1024
const NBB2 = Buffer.from('NBB2')
const BACKUP = Buffer.from('NBE2')
const scryptAsync = promisify(scrypt)
const derive = (password, salt) => scryptAsync(password, salt, 32, { N: 65_536, r: 8, p: 1, maxmem: 96 * 1024 * 1024 })

function readBounded (file, max) {
  const fd = fs.openSync(file, 'r')
  try {
    const stat = fs.fstatSync(fd)
    if (!stat.isFile() || stat.size > max) throw new Error('File exceeds the supported size or is not a regular file')
    const result = Buffer.alloc(stat.size)
    if (fs.readSync(fd, result, 0, result.length, 0) !== result.length || fs.fstatSync(fd).size !== result.length) throw new Error('File changed while reading')
    return result
  } finally { fs.closeSync(fd) }
}
function atomic (file, data, exclusive = false) {
  const dir = path.dirname(file)
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  const temp = path.join(dir, '.nbb-tmp-' + bytes(16).toString('hex'))
  try {
    const fd = fs.openSync(temp, 'wx', 0o600)
    try { fs.writeFileSync(fd, data); fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
    if (exclusive) fs.linkSync(temp, file)
    else fs.renameSync(temp, file)
    if (process.platform !== 'win32') {
      const handle = fs.openSync(dir, 'r')
      try { fs.fsyncSync(handle) } finally { fs.closeSync(handle) }
    }
  } finally {
    try { fs.unlinkSync(temp) } catch (e) { if (e.code !== 'ENOENT') throw e }
  }
}
const json = value => Buffer.from(JSON.stringify(value))
function localJson (file, fallback, max = 1024 * 1024) {
  try { return JSON.parse(readBounded(file, max).toString('utf8')) } catch (e) {
    if (e.code === 'ENOENT') return fallback
    throw e
  }
}
function readSecrets (file, safeStorage) {
  if (!safeStorage.isEncryptionAvailable() || safeStorage.getSelectedStorageBackend?.() === 'basic_text') throw new Error('System key storage is unavailable')
  let data
  try { data = JSON.parse(safeStorage.decryptString(readBounded(file, 8192))) } catch (e) {
    if (e.code !== 'ENOENT') throw e
    const device = identity()
    data = { key: bytes().toString('hex'), pem: device.privateKey.export({ type: 'pkcs8', format: 'pem' }) }
    atomic(file, safeStorage.encryptString(JSON.stringify(data)), true)
  }
  if (!hex(data.key) || typeof data.pem !== 'string' || !data.pem.startsWith('-----BEGIN PRIVATE KEY-----')) throw new Error('Invalid protected local key')
  return { key: Buffer.from(data.key, 'hex'), device: identity(data.pem) }
}
function encodeProject (key, project, value) {
  if (!hex(project)) throw new Error('Invalid project identity')
  const header = Buffer.concat([NBB2, Buffer.from(project, 'hex')])
  const plain = json(value)
  if (plain.length > MAX_PROJECT - 64) throw new Error('Project exceeds the local storage limit')
  return Buffer.concat([header, seal(key, plain, header)])
}
function decodeProject (key, project, data) {
  if (!hex(project) || data.length < 64 || data.length > MAX_PROJECT || !data.subarray(0, 4).equals(NBB2) ||
      data.subarray(4, 36).toString('hex') !== project) throw new Error('Invalid or different project file')
  return JSON.parse(unseal(key, data.subarray(36), data.subarray(0, 36)).toString('utf8'))
}
function decodeLegacy (data) {
  if (data.length < 9 || !data.subarray(0, 4).equals(Buffer.from('NBB1'))) throw new Error('Unsupported legacy project')
  const n = data.readUInt32BE(4)
  if (!n || n > 16384 || 8 + n >= data.length || data.length - 8 - n > MAX_UPDATE) throw new Error('Invalid legacy project length')
  const header = JSON.parse(data.subarray(8, 8 + n).toString('utf8'))
  if (header.v !== 1 || header.app !== 'notionbutbetter' || typeof header.name !== 'string' || !hex(header.key?.toLowerCase())) throw new Error('Invalid legacy project header')
  return { name: header.name.slice(0, 160), update: data.subarray(8 + n) }
}
function unpackBytes (s, max = MAX_UPDATE) {
  if (typeof s !== 'string' || s.length > Math.ceil(max / 3) * 4 || !/^[a-zA-Z0-9+/]*={0,2}$/.test(s)) throw new Error('Invalid binary encoding')
  const out = Buffer.from(s, 'base64')
  if (out.length > max || out.toString('base64') !== s) throw new Error('Invalid binary size or encoding')
  return out
}
function pass (value) {
  if (typeof value !== 'string' || value.length < 12 || value.length > 256) throw new Error('Use a passphrase of 12–256 characters')
  return value
}
async function encodeBackup (value, password) {
  const header = Buffer.concat([BACKUP, bytes(16)])
  const plain = json(value)
  if (plain.length > MAX_BACKUP - 48) throw new Error('Backup exceeds the supported size')
  return Buffer.concat([header, seal(await derive(pass(password), header.subarray(4)), plain, header)])
}
async function decodeBackup (data, password) {
  if (data.length < 48 || data.length > MAX_BACKUP || !data.subarray(0, 4).equals(BACKUP)) throw new Error('Invalid protected backup')
  const header = data.subarray(0, 20)
  const value = JSON.parse(unseal(await derive(pass(password), header.subarray(4)), data.subarray(20), header).toString('utf8'))
  if (value.v !== 2 || !hex(value.id) || !hex(value.owner) || typeof value.name !== 'string' || value.name.length > 160 || !Array.isArray(value.blobs) || value.blobs.length > 256) throw new Error('Invalid backup metadata')
  const blobs = new Map()
  let size = 0
  for (const item of value.blobs) {
    if (!Array.isArray(item) || !hex(item[0]) || blobs.has(item[0])) throw new Error('Invalid attachment manifest')
    const blob = unpackBytes(item[1], MAX_BLOB)
    size += blob.length
    if (size > MAX_BLOBS || hash(blob) !== item[0]) throw new Error('Invalid backup attachment integrity')
    blobs.set(item[0], blob)
  }
  return { ...value, update: unpackBytes(value.update), blobs }
}

class ProjectStore {
  constructor (dir, id, key) {
    this.dir = dir
    this.id = id
    this.key = key
    this.file = path.join(dir, 'project.nbb')
    this.rotatedAt = 0
  }
  load () {
    return decodeProject(this.key, this.id, readBounded(this.file, MAX_PROJECT))
  }
  save (value) {
    const data = encodeProject(this.key, this.id, value)
    atomic(this.file, data)
    return { at: Date.now(), size: data.length }
  }
  readConfirmation () {
    const file = path.join(this.dir, 'confirmed')
    const aad = Buffer.from('nbb-confirmation-v2:' + this.id)
    try {
      const value = JSON.parse(unseal(this.key, readBounded(file, 128), aad).toString('utf8'))
      if (!Number.isSafeInteger(value.revision) || value.revision < 0 || !Number.isSafeInteger(value.at)) throw new Error('Invalid confirmation')
      return value
    } catch (e) {
      if (e.code !== 'ENOENT') console.warn(JSON.stringify({ event: 'confirmation-invalid', project: this.id, error: e.message }))
      return null
    }
  }
  confirm (revision, at) {
    const aad = Buffer.from('nbb-confirmation-v2:' + this.id)
    atomic(path.join(this.dir, 'confirmed'), seal(this.key, json({ revision, at }), aad))
  }
  checkpoint (value, force = false) {
    const now = Date.now()
    if ((!force && now - this.rotatedAt < 5 * 60_000) || this.rotatedRevision === value.revision) return
    const data = encodeProject(this.key, this.id, value)
    const folder = path.join(this.dir, 'history')
    const file = path.join(folder, now + '-' + bytes(4).toString('hex') + '.nbb')
    atomic(file, data, true)
    const slots = fs.readdirSync(folder).filter(n => /^\d{13}-[a-f0-9]{8}\.nbb$/.test(n)).sort().reverse()
    for (const old of slots.slice(5)) fs.unlinkSync(path.join(folder, old))
    this.rotatedAt = now
    this.rotatedRevision = value.revision
  }
  contentOnly () {
    const dir = path.join(this.dir, 'history')
    const names = fs.readdirSync(dir).filter(n => /^\d{13}-[a-f0-9]{8}\.nbb$/.test(n)).sort().reverse()
    for (const name of names) {
      try { return decodeProject(this.key, this.id, readBounded(path.join(dir, name), MAX_PROJECT)) } catch (e) {
        console.warn(JSON.stringify({ event: 'checkpoint-invalid', project: this.id, error: e.message }))
      }
    }
    throw new Error('No valid recovery checkpoint')
  }
}
module.exports = {
  MAX_UPDATE, MAX_PROJECT, MAX_BLOB, MAX_BLOBS, MAX_BACKUP, atomic, localJson, readBounded, readSecrets, unpackBytes,
  encodeProject, decodeProject, decodeLegacy, encodeBackup, decodeBackup, ProjectStore
}
