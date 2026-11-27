import { spawn } from 'node:child_process'
const children = [
  spawn(process.execPath, ['server/main.mjs'], {
    stdio: 'inherit',
    env: { ...process.env, ATLAS_DEV: '1' },
  }),
  spawn(process.execPath, ['node_modules/vite/bin/vite.js'], {
    stdio: 'inherit',
  }),
]
const stop = () => children.forEach((p) => p.kill())
for (const child of children)
  child.on('exit', (code) => {
    stop()
    process.exit(code ?? 0)
  })
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
