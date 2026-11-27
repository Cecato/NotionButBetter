import { randomBytes, createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
const [file, name, role] = process.argv.slice(2)
if (!file || !name || !['admin', 'editor', 'reader'].includes(role))
  throw Error(
    'Uso: node scripts/user.mjs arquivo.json nome admin|editor|reader',
  )
const users = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : []
if (users.some((u) => u.name === name)) throw Error('Nome já cadastrado.')
const key = randomBytes(32).toString('base64url')
users.push({ name, role, hash: createHash('sha256').update(key).digest('hex') })
const temp = file + '.' + randomBytes(8).toString('hex')
writeFileSync(temp, JSON.stringify(users, null, 2), { mode: 0o600, flag: 'wx' })
renameSync(temp, file)
console.log('Chave pessoal de ' + name + ' (exibida uma vez): ' + key)
