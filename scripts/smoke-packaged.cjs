const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const assert = require('node:assert/strict')
const net = require('node:net')
const { once } = require('node:events')
const { spawn } = require('node:child_process')
const { setTimeout: wait } = require('node:timers/promises')
const version = require('../package.json').version

async function until (check, label, duration = 30_000) {
  const expires = Date.now() + duration
  while (Date.now() < expires) {
    const value = await check()
    if (value) return value
    await wait(200)
  }
  throw new Error('Timed out: ' + label)
}
async function port () {
  const server = net.createServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const port = server.address().port
  await new Promise(resolve => server.close(resolve))
  return port
}
async function bounded (promise, label, milliseconds = 15_000) {
  let timer
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Timed out: ' + label)), milliseconds)
    })])
  } finally { clearTimeout(timer) }
}
async function cdp (url) {
  const socket = new WebSocket(url)
  try {
    await bounded(new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true })
      socket.addEventListener('error', () => reject(new Error('DevTools connection failed')), { once: true })
      socket.addEventListener('close', () => reject(new Error('DevTools closed during connection')), { once: true })
    }), 'DevTools connection')
  } catch (error) { socket.close(); throw error }
  let seq = 0
  const pending = new Map()
  const events = new Map()
  const disconnect = () => {
    for (const request of pending.values()) request.reject(new Error('DevTools disconnected'))
    pending.clear()
  }
  socket.addEventListener('close', disconnect)
  socket.addEventListener('error', disconnect)
  socket.addEventListener('message', event => {
    const msg = JSON.parse(event.data)
    if (msg.method) events.get(msg.method)?.(msg.params)
    const request = pending.get(msg.id)
    if (!request) return
    pending.delete(msg.id)
    if (msg.error) request.reject(new Error(msg.error.message)); else request.resolve(msg.result)
  })
  async function request (method, params = {}) {
    const id = ++seq
    const result = new Promise((resolve, reject) => pending.set(id, { resolve, reject }))
    try {
      socket.send(JSON.stringify({ id, method, params }))
      return await bounded(result, method)
    } finally { pending.delete(id) }
  }
  return {
    request,
    on: (name, callback) => events.set(name, callback),
    evaluate: async expression => {
      const result = await request('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text)
      return result.result.value
    },
    close: () => socket.close()
  }
}

async function smoke (exe, home, test) {
  console.log('Testing ' + exe)
  const debugPort = await port()
  const env = { ...process.env, APPDATA: home, LOCALAPPDATA: home }
  const child = spawn(exe, ['--user-data-dir=' + home, '--lang=en', '--remote-debugging-port=' + debugPort, '--enable-logging=stderr'], {
    env, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe']
  })
  let log = ''
  child.stderr.on('data', data => { log = (log + data).slice(-5000) })
  child.on('error', error => { log += error.message })
  let chrome
  let browser
  let phase = 'launch'
  try {
    const endpoint = 'http://127.0.0.1:' + debugPort
    const ws = await until(async () => {
      try {
        const pages = await (await fetch(endpoint + '/json/list', { signal: AbortSignal.timeout(1000) })).json()
        return pages.find(page => page.url === 'nbb://app/index.html')?.webSocketDebuggerUrl
      } catch { return null }
    }, 'packaged renderer', 120_000)
    chrome = await cdp(ws)
    chrome.on('Page.javascriptDialogOpening', event => {
      log += '\nDialog: ' + event.message
      chrome.request('Page.handleJavaScriptDialog', { accept: true }).catch(() => {})
    })
    chrome.on('Runtime.exceptionThrown', event => { log += '\n' + (event.exceptionDetails.exception?.description || event.exceptionDetails.text) })
    await chrome.request('Page.enable')
    await chrome.request('Runtime.enable')
    const b = await (await fetch(endpoint + '/json/version', { signal: AbortSignal.timeout(5000) })).json()
    browser = await cdp(b.webSocketDebuggerUrl)
    phase = 'rendered application'
    await until(() => chrome.evaluate("Boolean(document.querySelector('.home, .ws'))"), 'rendered application')
    phase = 'renderer boundary'
    const boundary = await chrome.evaluate("({ require:typeof require, process:typeof process, bridge:typeof window.nbb, restricted:!('send' in window.nbb) && !('readFile' in window.nbb) })")
    assert.deepEqual(boundary, { require: 'undefined', process: 'undefined', bridge: 'object', restricted: true })
    phase = 'workspace behavior'
    await test(chrome)
    console.log('Verified ' + exe)
  } catch (error) { throw new Error(phase + ': ' + error.message + '\n' + log, { cause: error }) } finally {
    chrome?.close()
    if (browser) {
      await Promise.race([browser.request('Browser.close').catch(() => {}), wait(1000)])
      browser.close()
    }
    if (child.exitCode === null && child.signalCode === null) {
      await Promise.race([once(child, 'exit'), wait(3000)])
      if (child.exitCode === null && child.signalCode === null) child.kill()
    }
  }
}
const exe = (...parts) => path.resolve(process.env.NBB_DIST || 'dist', ...parts)
async function exec (file, args) {
  const child = spawn(file, args, { windowsHide: true, stdio: 'inherit' })
  const [code] = await once(child, 'exit')
  if (code !== 0) throw new Error(file + ' exited ' + code)
}
async function main () {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbb-package-'))
  const home = path.join(temp, 'profile')
  fs.mkdirSync(home)
  const testProject = 'Packaged smoke workspace'
  const edited = 'packaged durable edit'
  await smoke(exe('win-unpacked', 'NotionButBetter.exe'), home, async chrome => {
    const create = function () {
      window.testAssign = (input, value) => {
        const prototype = input.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
        Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, value)
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }
      const profile = document.querySelector('.home .home-profile input')
      window.testAssign(profile, 'Package test')
      document.querySelector('[data-ui=create-project]').click()
    }
    await chrome.evaluate('(' + create.toString() + ')()')
    await until(() => chrome.evaluate("Boolean(document.querySelector('[data-ui=project-name]'))"), 'project form')
    await chrome.evaluate("window.testAssign(document.querySelector('[data-ui=project-name]'), " + JSON.stringify(testProject) + "); document.querySelector('[data-ui=confirm-create]').click()")
    await until(() => chrome.evaluate("Boolean(document.querySelector('.ws .blocks textarea'))"), 'workspace created through UI')
    await chrome.evaluate("window.testAssign(document.querySelector('.blocks textarea'), " + JSON.stringify(edited) + ')')
    await until(async () => (await chrome.evaluate("document.querySelector('.blocks textarea')?.value")) === edited, 'project text edited')
    assert.equal(await chrome.evaluate("window.nbb.revealProject('..').then(() => false, () => true)"), true)
    assert.equal(await chrome.evaluate("fetch('https://example.invalid').then(() => false, () => true)"), true)
    await chrome.evaluate("location.href = 'https://example.invalid'; true")
    assert.equal(await chrome.evaluate('location.href'), 'nbb://app/index.html')
    await wait(200)
  })
  const verify = async chrome => {
    const catalog = await chrome.evaluate('window.nbb.catalog()')
    assert.ok(catalog.settings.projects.some(p => p.name === testProject))
    try {
      await until(async () => (await chrome.evaluate("Array.from(document.querySelectorAll('.blocks textarea'), input => input.value)")).includes(edited), 'saved content reopened', 10_000)
    } catch (e) {
      const state = await chrome.evaluate("({body:document.body.innerText.slice(0,600), blocks:[...document.querySelectorAll('.blocks textarea')].map(input=>input.value).slice(0,3), localKeys:Object.keys(localStorage)})")
      throw new Error(e.message + ' ' + JSON.stringify(state))
    }
  }
  await smoke(exe('win-unpacked', 'NotionButBetter.exe'), home, verify)
  if (!process.argv.includes('--unpacked-only')) await smoke(exe('NotionButBetter-Portable-' + version + '.exe'), home, verify)
  if (process.argv.includes('--install')) {
    const install = path.join(temp, 'installed')
    const installer = exe('NotionButBetter-Setup-' + version + '.exe')
    await exec(installer, ['/S', '/D=' + install])
    const uninstall = fs.readdirSync(install).find(name => /^uninstall.*\.exe$/i.test(name))
    if (!uninstall) throw new Error('Uninstaller not found')
    try { await smoke(path.join(install, 'NotionButBetter.exe'), home, verify) } finally {
      await exec(path.join(install, uninstall), ['/S'])
      await until(() => !fs.existsSync(path.join(install, 'NotionButBetter.exe')), 'uninstall complete')
    }
    await smoke(exe('win-unpacked', 'NotionButBetter.exe'), home, verify)
  }
  fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
  console.log('Packaged smoke completed')
}
module.exports = { smoke, until }

if (require.main === module) run()

function run () {
  let settled = false
  process.on('beforeExit', () => {
    if (!settled) { console.error('Packaged smoke stopped before all steps completed'); process.exitCode = 1 }
  })
  main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => { settled = true })
}
