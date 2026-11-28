// Capture the real packaged Electron renderer using an isolated, disposable user profile.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { smoke, until } = require('./smoke-packaged.cjs')

const [exe, output, phase = 'after'] = process.argv.slice(2)
if (!exe || !output || !['before', 'after'].includes(phase)) throw Error('Usage: node scripts/visual-check.cjs <exe> <folder> [before|after]')
const directory = path.resolve(output)
fs.mkdirSync(directory, { recursive: true })
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'nbb-visual-'))
const sizes = [[1280, 720], [1920, 1080], [2560, 1440]]
const notes = []

const theme = async (ui, name) => {
  await ui.evaluate("window.nbb.config().then(text => window.nbb.writeConfig(JSON.stringify({...JSON.parse(text), theme:'" + name + "', language:'en'})))")
  await until(() => ui.evaluate("document.documentElement.dataset.theme === '" + name + "'"), name + ' theme')
}
async function capture (ui, name) {
  const ss = await ui.request('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  fs.writeFileSync(path.join(directory, name + '.png'), Buffer.from(ss.data, 'base64'))
}
const escape = ui => ui.request('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
function createFixture () {
  window.visualSet = (element, text) => {
    const proto = element.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(element, text)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  }
  const [profile] = document.querySelectorAll('.home input[maxlength="160"]')
  window.visualSet(profile, 'Marina Costa')
  document.querySelector('[data-ui="create-project"]')?.click()
}
function submitFixture () {
  const title = document.querySelector('[data-ui="project-name"]') || document.querySelectorAll('.home input[maxlength="160"]')[1]
  window.visualSet(title, 'Studio North')
  const create = document.querySelector('[data-ui="confirm-create"]') || title.closest('.card').querySelector('button.primary')
  create.click()
}
async function run () {
  try {
    await smoke(path.resolve(exe), home, async ui => {
      await ui.request('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false })
      await theme(ui, 'light')
      await capture(ui, 'home-light')
      if (phase === 'after') {
        await theme(ui, 'dark')
        await capture(ui, 'home-dark')
        await theme(ui, 'light')
      }
      await ui.evaluate('(' + createFixture.toString() + ')()')
      if (phase === 'after') await until(() => ui.evaluate("Boolean(document.querySelector('[data-ui=project-name]'))"), 'project form')
      await ui.evaluate('(' + submitFixture.toString() + ')()')
      await until(() => ui.evaluate("document.querySelectorAll('.blocks textarea').length >= 5"), 'seed page')
      await ui.evaluate("window.visualSet(document.querySelector('#title-input'), 'Studio handbook'); document.activeElement.blur()")

      if (phase === 'after') {
        assert.ok(await ui.evaluate("Boolean(document.querySelector('.docIcon svg.lucide-book-open') && document.querySelector('.side .ico svg.lucide-library'))"))
        await ui.evaluate("document.querySelector('.docIcon').click()")
        await until(() => ui.evaluate("Boolean(document.querySelector('.menu .emojis svg.lucide-file-text'))"), 'Lucide icon picker')
        await capture(ui, 'icon-picker-light')
        await ui.evaluate("document.querySelector('.iconPickerExtras summary').click(); [...document.querySelectorAll('.iconPickerExtras button')].find(button => button.textContent === '\u{1F4C4}').click()")
        await until(() => ui.evaluate("document.querySelector('.docIcon').textContent === '\u{1F4C4}'"), 'explicitly selected legacy emoji is preserved')
        await ui.evaluate("document.querySelector('.docIcon').click()")
        await until(() => ui.evaluate("Boolean(document.querySelector('.menu svg.lucide-book-open'))"), 'reopened icon picker')
        await ui.evaluate("document.querySelector('.menu svg.lucide-book-open').closest('button').click()")
        await until(() => ui.evaluate("Boolean(document.querySelector('.docIcon svg.lucide-book-open'))"), 'selected Lucide icon')
      }
      for (const name of ['light', 'dark']) {
        await theme(ui, name)
        for (const [width, height] of sizes) {
          await ui.request('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
          const geometry = await ui.evaluate("({view:[innerWidth,innerHeight], overflow:document.documentElement.scrollWidth > innerWidth, page: Math.round(document.querySelector('.paper').getBoundingClientRect().width), side:Math.round(document.querySelector('.side').getBoundingClientRect().width), document: getComputedStyle(document.querySelector('.main')).backgroundColor})")
          assert.deepEqual(geometry.view, [width, height])
          assert.equal(geometry.overflow, false)
          if (phase === 'after') assert.deepEqual([geometry.page, geometry.side], [720, 252])
          notes.push({ name, width, height, ...geometry })
          await capture(ui, 'editor-' + name + '-' + width)
        }
        await ui.request('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false })
        await ui.evaluate("document.querySelector('.topbar .share').click()")
        await until(() => ui.evaluate("Boolean(document.querySelector('.modal'))"), 'sharing dialog')
        await capture(ui, 'sharing-' + name)
        await escape(ui)
        await until(() => ui.evaluate("!document.querySelector('.modal')"), 'dismiss sharing')
        await ui.evaluate("document.querySelector('.side .brand > button').click()")
        await until(() => ui.evaluate("Boolean(document.querySelector('.settings'))"), 'settings')
        await capture(ui, 'settings-' + name)
        await ui.evaluate("document.querySelector('.settings .back').click()")
        await until(() => ui.evaluate("Boolean(document.querySelector('.blocks textarea'))"), 'return to editor')
        const task = await ui.evaluate("(() => { const item = [...document.querySelectorAll('.trow')].find(el => el.querySelector('.tt')?.textContent === 'Tasks'); if (!item) return false; item.click(); return true })()")
        if (task) {
          await until(() => ui.evaluate("Boolean(document.querySelector('.kanban'))"), 'task board')
          if (phase === 'after' && name === 'light') {
            await ui.evaluate("document.querySelector('.kanban .addt').click()")
            await until(() => ui.evaluate("Boolean(document.querySelector('.kanban .newt'))"), 'new task field')
            await ui.evaluate("window.visualSet(document.querySelector('.kanban .newt'), 'Prepare the release notes')")
            await ui.request('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 })
            await until(() => ui.evaluate("document.querySelector('.kanban .tcard')?.textContent.includes('Prepare the release notes')"), 'new task saved')
            await ui.evaluate("document.querySelectorAll('.task-toolbar .seg button')[1].click()")
            await until(() => ui.evaluate("document.querySelector('table.list')?.textContent.includes('Prepare the release notes')"), 'task visible in list')
            await capture(ui, 'task-list-light')
            await ui.evaluate("document.querySelectorAll('.task-toolbar .seg button')[0].click()")
            await until(() => ui.evaluate("Boolean(document.querySelector('.kanban .tcard'))"), 'return to kanban')
          }
          await capture(ui, 'board-' + name)
          await ui.evaluate("document.querySelector('.trow').click()")
        }
      }

      if (phase === 'after') {
        const point = await ui.evaluate("(() => { const r = document.querySelector('.block').getBoundingClientRect(); return { x:r.left + 40, y:r.top + 10 } })()")
        await ui.request('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })
        await until(() => ui.evaluate("getComputedStyle(document.querySelector('.block-actions')).opacity === '1'"), 'block hover controls')
        await capture(ui, 'block-hover-dark')
        const result = await ui.evaluate("(() => { const textarea = document.querySelector('[data-type=text] textarea'); textarea.focus(); window.visualSet(textarea, '/heading'); return textarea.closest('[data-bid]').dataset.bid })()")
        await until(() => ui.evaluate("Boolean(document.querySelector('[data-ui=block-command]'))"), 'filterable slash command')
        await capture(ui, 'commands-dark')
        await ui.request('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 })
        await until(() => ui.evaluate("document.querySelector('[data-bid=\"" + result + "\"]').dataset.type === 'h1'"), 'slash conversion keeps block identity')
        await ui.evaluate("(() => { const blocks = [...document.querySelectorAll('[data-bid]')]; const first = blocks[0]; const last = blocks.at(-1); const dataTransfer = new DataTransfer(); first.querySelector('.handle').dispatchEvent(new DragEvent('dragstart', {bubbles:true, dataTransfer})); const y = last.getBoundingClientRect().bottom - 1; last.dispatchEvent(new DragEvent('dragover', {bubbles:true,cancelable:true,dataTransfer,clientY:y})); last.dispatchEvent(new DragEvent('drop', {bubbles:true,cancelable:true,dataTransfer,clientY:y})); window.visualDragged = first.dataset.bid })()")
        await until(() => ui.evaluate("[...document.querySelectorAll('[data-bid]')].at(-1).dataset.bid === window.visualDragged"), 'drag preserves identity and reorders block')
        await ui.evaluate("document.querySelector('.brand .tool').click()")
        assert.equal(await ui.evaluate("Boolean(document.querySelector('.side'))"), false)
        await ui.evaluate("document.querySelector('.crumbs .tool').click()")
        assert.equal(await ui.evaluate("Boolean(document.querySelector('.side'))"), true)
      }
    })
    fs.writeFileSync(path.join(directory, 'geometry.json'), JSON.stringify(notes, null, 2) + '\n')
  } finally { fs.rmSync(home, { recursive: true, force: true, maxRetries: 6, retryDelay: 300 }) }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
