import { readdirSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { createHash } from 'node:crypto'
const root = 'dist'
function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
  )
}
const assets = files(root)
  .map((p) => '/' + relative(root, p).replaceAll('\\', '/'))
  .filter((p) => p !== '/local-worker.js')
const version = createHash('sha256')
  .update(assets.join('\n'))
  .digest('hex')
  .slice(0, 12)
writeFileSync(
  join(root, 'offline-assets.json'),
  JSON.stringify(['/', ...assets]),
)
writeFileSync(join(root, 'offline-version.json'), JSON.stringify({ version }))
