// Empacota src/ (React) em renderer/app.bundle.js + app.bundle.css.
// O renderer roda com nodeIntegration, então módulos do Node/Electron ficam como `require` em tempo de execução.
// Uso: node build.mjs [--watch]
import * as esbuild from 'esbuild'

const options = {
  entryPoints: ['src/main.jsx'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'chrome140',
  outfile: 'renderer/app.bundle.js',
  external: ['electron'],
  loader: { '.js': 'jsx' },
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  sourcemap: 'linked',
  logLevel: 'info'
}

if (process.argv.includes('--watch')) {
  const ctx = await esbuild.context(options)
  await ctx.watch()
  console.log('watching src/ … (Ctrl+R na janela do app recarrega)')
} else {
  await esbuild.build(options)
}
