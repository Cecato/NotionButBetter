const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')

const dist = path.resolve(process.env.NBB_DIST || 'dist')
const root = fs.readdirSync(dist).filter(name => /^NotionButBetter-(Setup|Portable)-.+\.exe$/.test(name))
if (root.length !== 2 || !fs.existsSync(path.join(dist, 'win-unpacked', 'NotionButBetter.exe'))) throw new Error('All three Windows targets are required')
const unpacked = fs.readdirSync(path.join(dist, 'win-unpacked'), { recursive: true, withFileTypes: true })
  .filter(item => item.isFile()).map(item => path.relative(dist, path.join(item.parentPath, item.name)))
async function main () {
  const result = []
  for (const name of [...root, ...unpacked].sort()) {
    const hash = createHash('sha256')
    for await (const chunk of fs.createReadStream(path.join(dist, name))) hash.update(chunk)
    result.push(hash.digest('hex') + '  ' + name.split(path.sep).join('/'))
  }
  fs.writeFileSync(path.join(dist, 'SHA256SUMS.txt'), result.join('\n') + '\n')
  console.log('SHA-256: ' + result.length + ' files')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
