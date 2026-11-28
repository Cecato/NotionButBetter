// Bundles src/ (React) into renderer/app.bundle.js + app.bundle.css.
// The renderer targets Chromium and uses the preload contract for desktop operations.
// Usage: node build.mjs [--watch]
import * as esbuild from 'esbuild'

const options = {
  entryPoints: ['src/main.jsx'],
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: 'chrome140',
  outfile: 'renderer/app.bundle.js',
  loader: { '.js': 'jsx', '.woff2': 'dataurl', '.woff': 'dataurl', '.ttf': 'dataurl' },
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'info'
}

if (process.argv.includes('--watch')) {
  const ctx = await esbuild.context(options)
  await ctx.watch()
  console.log('watching src/ … (Ctrl+R in the app window reloads)')
} else {
  await esbuild.build(options)
}
