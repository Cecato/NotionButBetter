const { ipcRenderer, clipboard } = require('electron')
const path = require('path')
const fs = require('fs')
const crypto = require('crypto')
const { Workspace, bindTextarea, decodeNbb, wrapNbb, STATUSES, PRIORITIES, uid, LOCAL } = require('./store.js')

// ---------- helpers ----------
const $ = s => document.querySelector(s)
function el (tag, props = {}, children = []) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue
    if (k === 'class') e.className = v
    else if (k === 'text') e.textContent = v
    else if (k === 'style') e.style.cssText = v
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v)
    else if (k in e && k !== 'list') e[k] = v
    else e.setAttribute(k, v)
  }
  for (const c of [].concat(children)) if (c != null && c !== false) e.append(c)
  return e
}
let toastT
function toast (msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show')
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200)
}
// debounce por timeout (rAF pára quando a janela está minimizada/oculta e perderíamos atualizações)
function raf (fn) { let p = false; return () => { if (p) return; p = true; setTimeout(() => { p = false; fn() }, 30) } }
const COLORS = ['#ff7a7a', '#ffb86b', '#f6e05e', '#7be0a0', '#6bd6e6', '#7aa7ff', '#c39bff', '#ff8ad8']
const EMOJIS = '📁 📂 📄 📝 📜 📚 📌 🎮 🕹️ 👾 🎯 🏆 ⚔️ 🛡️ 🏹 🧙 🐉 👹 💀 🚀 🌍 🗺️ 🏰 🌲 🎨 🖌️ 🖼️ 🎬 🎞️ 🎭 🔊 🎵 🎧 🎹 💻 ⚙️ 🧩 🔧 🛠️ 🐛 🔬 🧪 💡 ⭐ 🔥 ❤️ ✅ ❌ ⚠️ 📅 ⏱️ 💰 📈 📊 🧠 💬 🔒 🔗 📦 🧱 🧮 🎲'.split(' ')

function avatar (u, size) {
  return el('span', { class: 'av', title: u.name, style: `background:${u.color}${size ? `;width:${size}px;height:${size}px` : ''}`, text: (u.name || '?').trim().charAt(0).toUpperCase() })
}

// menus / popups
let closeMenu = null
function showMenu (x, y, items, extra) {
  if (closeMenu) closeMenu()
  const m = el('div', { class: 'menu' })
  if (extra) m.append(extra)
  for (const it of items) {
    if (it === '-') m.append(el('hr'))
    else m.append(el('button', { class: it.danger ? 'danger' : '', text: it.label, onclick: () => { close(); it.run() } }))
  }
  document.body.append(m)
  const r = m.getBoundingClientRect()
  m.style.left = Math.max(4, Math.min(x, innerWidth - r.width - 4)) + 'px'
  m.style.top = Math.max(4, Math.min(y, innerHeight - r.height - 4)) + 'px'
  const down = e => { if (!m.contains(e.target)) close() }
  const key = e => { if (e.key === 'Escape') close() }
  function close () { m.remove(); document.removeEventListener('mousedown', down, true); document.removeEventListener('keydown', key, true); closeMenu = null }
  setTimeout(() => { document.addEventListener('mousedown', down, true); document.addEventListener('keydown', key, true) })
  closeMenu = close
  return close
}
function pickIcon (x, y, cb) {
  const grid = el('div', { class: 'emojis' })
  const custom = el('input', { class: 'field', placeholder: 'Colar emoji…', style: 'margin:4px;width:calc(100% - 8px)' })
  const pick = e => { if (closeMenu) closeMenu(); cb(e) }
  EMOJIS.forEach(e => grid.append(el('button', { text: e, onclick: () => pick(e) })))
  custom.addEventListener('keydown', e => { if (e.key === 'Enter' && custom.value.trim()) pick(custom.value.trim().slice(0, 4)) })
  showMenu(x, y, [], el('div', {}, [custom, grid]))
  custom.focus()
}
function modal (build) {
  const ov = el('div', { class: 'overlay' })
  const box = el('div', { class: 'modal' })
  const disposers = []
  const close = () => { disposers.forEach(d => d()); ov.remove(); document.removeEventListener('keydown', esc) }
  const esc = e => { if (e.key === 'Escape') close() }
  ov.addEventListener('mousedown', e => { if (e.target === ov) close() })
  document.addEventListener('keydown', esc)
  build(box, close, disposers)
  ov.append(box); document.body.append(ov)
  return close
}

// ---------- estado global ----------
let dataDir, docsDir, settingsFile, settings, ws = null
let current = null // id do nó aberto
let expanded = new Set()
let viewDisposers = []
let onWsEvents = []

// cada projeto = 1 arquivo .nbb com TODO o conteúdo (backup / sync por pasta)
function ensureFileName (p) {
  const safe = (p.name || 'projeto').replace(/[^\w\- ]+/g, '').trim().slice(0, 40) || 'projeto'
  p.file = path.join(docsDir, `${safe}-${p.id.slice(0, 4)}.nbb`)
}
function ensureFile (p) {
  if (p.file) return
  ensureFileName(p)
  const legacy = path.join(dataDir, 'projects', p.id + '.ydoc') // versão 1.0.0
  try {
    if (fs.existsSync(legacy) && !fs.existsSync(p.file)) {
      fs.mkdirSync(docsDir, { recursive: true })
      fs.writeFileSync(p.file, wrapNbb(p.name, p.key, fs.readFileSync(legacy)))
    }
  } catch (e) { console.error('migrate', e) }
}
function saveSettings () { fs.writeFileSync(settingsFile, JSON.stringify(settings, null, 2)) }

async function main () {
  dataDir = await ipcRenderer.invoke('userData')
  settingsFile = path.join(dataDir, 'settings.json')
  try { settings = JSON.parse(fs.readFileSync(settingsFile, 'utf8')) } catch { settings = {} }
  settings.profile = settings.profile || { id: uid(), name: '', color: COLORS[Math.floor(Math.random() * COLORS.length)] }
  settings.projects = settings.projects || []
  docsDir = path.join(await ipcRenderer.invoke('documents'), 'NotionButBetter')
  settings.projects.forEach(ensureFile)
  saveSettings()
  renderHome()
}

// ---------- HOME ----------
const TEMPLATES = [['default', '📚 Padrão'], ['gamedev', '🎮 Game dev'], ['blank', '📄 Em branco']]
function renderHome () {
  const app = $('#app'); app.innerHTML = ''
  const name = el('input', { class: 'field', placeholder: 'Seu nome (aparece para os amigos)', value: settings.profile.name, style: 'max-width:320px' })
  name.addEventListener('input', () => { settings.profile.name = name.value; saveSettings() })
  const pname = el('input', { class: 'field', placeholder: 'Nome do projeto' })
  const tpl = el('select', { style: 'min-width:170px' }, TEMPLATES.map(t => el('option', { value: t[0], text: t[1] })))
  const code = el('input', { class: 'field', placeholder: 'Cole o código de convite (nbb-…)' })
  const needName = () => { if (!settings.profile.name.trim()) { toast('Digite seu nome primeiro'); name.focus(); return true } }

  const create = () => {
    if (needName()) return
    const n = pname.value.trim(); if (!n) { toast('Dê um nome ao projeto'); pname.focus(); return }
    const p = { id: uid(), key: crypto.randomBytes(32).toString('hex'), name: n }
    ensureFile(p); settings.projects.push(p); saveSettings(); openProject(p, true, tpl.value)
  }
  const join = () => {
    if (needName()) return
    const key = code.value.trim().replace(/^nbb-/, '')
    if (!/^[0-9a-f]{64}$/i.test(key)) { toast('Código inválido'); return }
    let p = settings.projects.find(x => x.key === key.toLowerCase())
    if (!p) { p = { id: uid(), key: key.toLowerCase(), name: 'Projeto compartilhado' }; ensureFile(p); settings.projects.push(p); saveSettings() }
    openProject(p, false)
  }

  const openFile = async () => {
    if (needName()) return
    const f = await ipcRenderer.invoke('openDialog', { title: 'Abrir projeto', filters: [{ name: 'Projeto NotionButBetter', extensions: ['nbb'] }], properties: ['openFile'] })
    if (!f) return
    try {
      const buf = fs.readFileSync(f); const { header } = decodeNbb(buf)
      if (!/^[0-9a-f]{64}$/i.test(header.key || '')) throw new Error('arquivo sem chave de projeto')
      let p = settings.projects.find(x => x.key === header.key)
      if (p) { await openProject(p, false); try { ws.importBuffer(buf); toast('Conteúdo do arquivo mesclado ao projeto') } catch (e) { toast(e.message) } return }
      p = { id: uid(), key: header.key, name: header.name || 'Projeto', file: f }
      settings.projects.push(p); saveSettings(); openProject(p, false)
    } catch (e) { toast('Não foi possível abrir: ' + e.message) }
  }
  const list = el('div')
  if (!settings.projects.length) list.append(el('div', { class: 'dim', text: 'Nenhum projeto ainda.' }))
  for (const p of settings.projects) {
    list.append(el('div', { class: 'proj', onclick: () => { if (!needName()) openProject(p, false) } }, [
      el('span', { class: 'ic', text: '📁' }),
      el('span', { class: 'nm' }, [el('div', { text: p.name }), el('div', { class: 'dim small', style: 'font-weight:400', text: p.file })]),
      el('button', { class: 'btn small', text: '📂', title: 'Mostrar arquivo na pasta', onclick: e => { e.stopPropagation(); ipcRenderer.invoke('reveal', p.file) } }),
      el('button', { class: 'btn danger small', text: 'Remover', onclick: e => {
        e.stopPropagation()
        if (confirm(`Remover "${p.name}" da lista?\n\nO arquivo .nbb continua no disco (${p.file}) e você pode reabri-lo depois.`)) {
          settings.projects = settings.projects.filter(x => x !== p); saveSettings(); renderHome()
        }
      } })
    ]))
  }
  app.append(el('div', { class: 'home' }, [
    el('h1', { text: '📝 NotionButBetter' }),
    el('div', { class: 'sub', text: 'Workspace colaborativo para o seu time. Sem servidor: os computadores se conectam direto (P2P).' }),
    el('div', { class: 'card' }, [el('h3', { text: 'Seu perfil' }), name]),
    el('div', { class: 'card' }, [el('h3', { text: 'Criar novo projeto' }), el('div', { class: 'row' }, [pname, tpl, el('button', { class: 'btn primary', text: 'Criar', onclick: create })]), el('div', { class: 'dim small', style: 'margin-top:8px', text: 'Modelo: define as pastas e páginas iniciais do projeto.' })]),
    el('div', { class: 'card' }, [el('h3', { text: 'Entrar no projeto de um amigo' }), el('div', { class: 'row' }, [code, el('button', { class: 'btn primary', text: 'Entrar', onclick: join })])]),
    el('div', { class: 'card' }, [el('h3', { text: 'Abrir arquivo de projeto (.nbb)' }), el('div', { class: 'dim small', style: 'margin-bottom:10px', text: 'Abre um backup ou um arquivo que um amigo mandou (ou que está numa pasta sincronizada: Dropbox, Drive, Syncthing…).' }), el('button', { class: 'btn', text: '📥 Escolher arquivo…', onclick: openFile })]),
    el('div', { class: 'card' }, [el('h3', { text: 'Seus projetos' }), list])
  ]))
  pname.addEventListener('keydown', e => e.key === 'Enter' && create())
  code.addEventListener('keydown', e => e.key === 'Enter' && join())
}

// ---------- WORKSPACE ----------
async function openProject (p, isCreator, template) {
  settings.profile.name = settings.profile.name.trim()
  saveSettings()
  ws = new Workspace(p, settings.profile)
  if (ws.loadError) { const w = ws; ws = null; alert('Não consegui ler o arquivo do projeto:\n' + p.file + '\n\n' + w.loadError + '\n\nO arquivo NÃO foi alterado.'); return }
  try { expanded = new Set(JSON.parse(localStorage.getItem('exp:' + p.id) || '[]')) } catch { expanded = new Set() }
  current = localStorage.getItem('cur:' + p.id) || null
  ws.init(isCreator, template)
  buildShell()
  const on = (ev, fn) => { ws.on(ev, fn); onWsEvents.push([ev, fn]) }
  on('tree', raf(() => { renderTree(); refreshHeader(); if (!current && ws.children(null).length) select(ws.children(null)[0].id) }))
  on('fileMerged', () => toast('Arquivo do projeto mudou no disco — mesclado'))
  on('saveError', () => toast('⚠️ Erro ao salvar o arquivo: ' + ws.saveError))
  on('awareness', raf(() => { renderTree(); renderPresence() }))
  on('peers', raf(renderPresence))
  on('members', raf(renderPresence))
  on('meta', () => {
    const nm = ws.meta.get('name')
    if (nm && p.name !== nm) { p.name = nm; saveSettings() }
    $('#pname').textContent = ws.name
    // projeto que entrou por convite: renomeia o arquivo padrão quando o nome real chegar
    if (nm && path.basename(p.file).startsWith('Projeto compartilhado-') && path.dirname(p.file) === docsDir) {
      const old = p.file; const tmp = { id: p.id, name: nm }; tmp.file = null
      ensureFileName(tmp)
      try { ws.moveFileTo(tmp.file); try { fs.unlinkSync(old) } catch {} saveSettings() } catch (e) { console.error(e) }
    }
  })
  renderTree(); renderPresence()
  const first = ws.children(null)[0]
  select(current && ws.nodeData(current) && ws.isVisible(current) ? current : first ? first.id : null)
}

async function leaveProject () {
  disposeView()
  for (const [ev, fn] of onWsEvents) ws.off(ev, fn)
  onWsEvents = []
  const w = ws; ws = null
  await w.close()
  renderHome()
}

function buildShell () {
  const app = $('#app'); app.innerHTML = ''
  app.append(el('div', { class: 'ws' }, [
    el('div', { class: 'side' }, [
      el('div', { class: 'side-head' }, [el('span', { text: '📚' }), el('span', { class: 'nm', id: 'pname', text: ws.name })]),
      el('div', { class: 'sec-label', text: 'PESSOAS' }),
      el('div', { class: 'people', id: 'presence-side' }),
      el('div', { class: 'sec-label', text: 'PÁGINAS' }),
      el('div', { class: 'tree', id: 'tree',
        ondragover: e => { if (e.target.id === 'tree') e.preventDefault() },
        ondrop: e => { if (e.target.id === 'tree' && dragId) { ws.moveNode(dragId, null); dragId = null } },
        oncontextmenu: e => { if (e.target.id === 'tree') { e.preventDefault(); newMenu(e.clientX, e.clientY, null) } } }),
      el('div', { class: 'side-foot' }, [
        el('button', { class: 'btn', text: '+ Pasta', onclick: () => createNode('folder', null) }),
        el('button', { class: 'btn', text: '+ Página', onclick: () => createNode('page', null) }),
        el('button', { class: 'btn', text: '+ Tarefas', onclick: () => createNode('board', null) }),
        el('button', { class: 'btn', style: 'flex-basis:100%', text: '← Projetos', onclick: leaveProject })
      ])
    ]),
    el('div', { class: 'mainwrap' }, [
      el('div', { class: 'topbar' }, [
        el('div', { class: 'crumbs', id: 'crumbs' }),
        el('div', { class: 'presence', id: 'presence' }),
        el('div', { class: 'status', id: 'status' }),
        el('button', { class: 'btn', text: '💾 Arquivo', onclick: showFileModal }),
        el('button', { class: 'btn primary', text: '🔗 Convidar', onclick: showInvite })
      ]),
      el('div', { class: 'main', id: 'main' })
    ])
  ]))
}

function showInvite () {
  const codeStr = 'nbb-' + ws.project.key
  modal((box, close) => {
    box.append(
      el('h2', { text: 'Convidar amigos' }),
      el('div', { class: 'dim', text: 'Mande este código para eles. Em "Entrar no projeto de um amigo", é só colar. Todos precisam estar com o app aberto para sincronizar; quem estiver offline recebe as mudanças quando voltar.' }),
      el('div', { class: 'code', text: codeStr }),
      el('div', { class: 'row' }, [
        el('button', { class: 'btn primary', text: 'Copiar código', onclick: () => { clipboard.writeText(codeStr); toast('Código copiado!') } }),
        el('button', { class: 'btn', text: 'Fechar', onclick: close })
      ]),
      el('p', { class: 'dim small', text: 'Quem tem o código acessa o projeto — compartilhe só com seus amigos.' })
    )
  })
}

function showFileModal () {
  modal((box, close) => {
    const pathEl = el('div', { class: 'code', text: ws.file })
    box.append(
      el('h2', { text: 'Arquivo do projeto' }),
      el('div', { class: 'dim', text: 'Todo o conteúdo (páginas, pastas, tarefas) fica em UM arquivo .nbb, salvo automaticamente. Copie-o para fazer backup. Se ele estiver numa pasta sincronizada (Dropbox, Google Drive, Syncthing, git…), as mudanças que chegarem pelo arquivo são mescladas automaticamente, sem conflito.' }),
      pathEl,
      el('div', { class: 'row', style: 'flex-wrap:wrap' }, [
        el('button', { class: 'btn', text: '📂 Mostrar na pasta', onclick: () => ipcRenderer.invoke('reveal', ws.file) }),
        el('button', { class: 'btn', text: '📤 Exportar cópia…', onclick: async () => {
          const f = await ipcRenderer.invoke('saveDialog', { title: 'Exportar cópia', defaultPath: `${ws.name}-backup.nbb`, filters: [{ name: 'Projeto NotionButBetter', extensions: ['nbb'] }] })
          if (f) { try { ws.exportTo(f); toast('Cópia exportada') } catch (e) { toast('Erro: ' + e.message) } }
        } }),
        el('button', { class: 'btn', text: '📥 Mesclar arquivo…', onclick: async () => {
          const f = await ipcRenderer.invoke('openDialog', { title: 'Mesclar arquivo .nbb', filters: [{ name: 'Projeto NotionButBetter', extensions: ['nbb'] }], properties: ['openFile'] })
          if (f) { try { ws.importBuffer(fs.readFileSync(f)); toast('Arquivo mesclado ao projeto') } catch (e) { toast(e.message) } }
        } }),
        el('button', { class: 'btn', text: '📁 Mudar local do arquivo…', onclick: async () => {
          const f = await ipcRenderer.invoke('saveDialog', { title: 'Novo local do arquivo do projeto', defaultPath: ws.file, filters: [{ name: 'Projeto NotionButBetter', extensions: ['nbb'] }] })
          if (f) { try { ws.moveFileTo(f); saveSettings(); pathEl.textContent = ws.file; toast('Arquivo movido (o antigo continua onde estava)') } catch (e) { toast('Erro: ' + e.message) } }
        } })
      ]),
      el('p', { class: 'dim small', text: 'Atenção: o arquivo contém a chave de acesso do projeto — não o publique.' }),
      el('div', { class: 'row', style: 'justify-content:flex-end' }, [el('button', { class: 'btn primary', text: 'Fechar', onclick: close })])
    )
  })
}

function renderPresence () {
  if (!ws) return
  const online = ws.online
  const pr = $('#presence'); if (pr) { pr.innerHTML = ''; online.forEach(u => pr.append(avatar(u))) }
  const side = $('#presence-side')
  if (side) {
    side.innerHTML = ''
    const me = settings.profile
    const onlineIds = new Set(online.map(u => u.id))
    const person = (u, label, isOn, page) => el('div', { class: 'person' + (isOn ? '' : ' off'), title: page || '' }, [
      avatar(u), el('span', { class: 'pn', text: u.name }), label && el('span', { class: 'pl', text: label }),
      el('i', { class: 'pdot' + (isOn ? ' on' : '') })
    ])
    side.append(person(me, 'você', true))
    const known = []; ws.members.forEach((v, k) => { if (k !== me.id) known.push({ id: k, name: v.name, color: v.color }) })
    known.sort((x, y) => (onlineIds.has(y.id) - onlineIds.has(x.id)) || x.name.localeCompare(y.name))
    for (const u of known) {
      const on = online.find(o => o.id === u.id)
      const pg = on && on.page && ws.nodeData(on.page)
      side.append(person(u, pg ? '· ' + pg.title : '', !!on))
    }
    if (!known.length) side.append(el('div', { class: 'dim small', style: 'padding:2px 6px', text: 'Só você por enquanto. Use 🔗 Convidar.' }))
  }
  const st = $('#status'); if (!st) return
  st.innerHTML = ''
  const n = ws.peerCount
  st.append(el('i', { class: n ? 'on' : '' }), el('span', { text: n ? `${online.length || n} online` : (ws.netReady ? 'aguardando amigos…' : 'conectando…') }))
  st.title = n ? 'Conectado direto (P2P)' : 'Ninguém conectado agora. Suas alterações ficam salvas e sincronizam quando alguém entrar.'
}

// ---------- ÁRVORE ----------
let dragId = null; let treePending = false
function persistExp () { localStorage.setItem('exp:' + ws.project.id, JSON.stringify([...expanded])) }

function renderTree () {
  if (!ws) return
  if (dragId) { treePending = true; return }
  const root = $('#tree'); root.innerHTML = ''
  const online = ws.online
  const walk = (parent, depth) => {
    for (const n of ws.children(parent)) {
      const kids = n.type === 'board' ? [] : ws.children(n.id)
      root.append(treeRow(n, depth, kids.length > 0, online))
      if (expanded.has(n.id) && kids.length) walk(n.id, depth + 1)
    }
  }
  walk(null, 0)
  if (!root.children.length) root.append(el('div', { class: 'empty', text: 'Vazio. Crie uma pasta ou página abaixo ↓' }))
}

function treeRow (n, depth, hasKids, online) {
  const open = expanded.has(n.id)
  const row = el('div', { class: 'trow' + (n.id === current ? ' sel' : ''), draggable: true, style: `padding-left:${6 + depth * 16}px` }, [
    el('span', { class: 'chev', text: hasKids ? (open ? '▼' : '▶') : '', onclick: e => { e.stopPropagation(); toggle(n.id) } }),
    el('span', { class: 'ico', text: n.icon, onclick: e => { e.stopPropagation(); pickIcon(e.clientX, e.clientY, ic => ws.setNode(n.id, 'icon', ic)) } }),
    el('span', { class: 'tt', text: n.title || 'Sem título' }),
    el('span', { class: 'dots' }, online.filter(u => u.page === n.id).map(u => el('span', { class: 'dot', style: `background:${u.color}`, title: u.name }))),
    el('span', { class: 'acts' }, [
      n.type !== 'board' && el('button', { text: '+', title: 'Novo dentro', onclick: e => { e.stopPropagation(); newMenu(e.clientX, e.clientY, n.id) } }),
      el('button', { text: '⋯', title: 'Opções', onclick: e => { e.stopPropagation(); nodeMenu(e.clientX, e.clientY, n) } })
    ])
  ])
  row.addEventListener('click', () => { select(n.id); if (n.type === 'folder' && hasKids) toggle(n.id, true) })
  row.addEventListener('contextmenu', e => { e.preventDefault(); nodeMenu(e.clientX, e.clientY, n) })
  row.addEventListener('dragstart', e => { dragId = n.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', n.id) })
  row.addEventListener('dragend', () => { dragId = null; clearDrop(); if (treePending) { treePending = false; renderTree() } })
  const zone = e => {
    const r = row.getBoundingClientRect(); const y = (e.clientY - r.top) / r.height
    if (n.type === 'board') return y < 0.5 ? 'before' : 'after'
    return y < 0.25 ? 'before' : y > 0.75 ? 'after' : 'inside'
  }
  row.addEventListener('dragover', e => {
    if (!dragId || dragId === n.id || ws.isDescendant(n.id, dragId)) return
    e.preventDefault(); clearDrop(); row.classList.add('drop-' + zone(e))
  })
  row.addEventListener('dragleave', () => row.classList.remove('drop-before', 'drop-after', 'drop-inside'))
  row.addEventListener('drop', e => {
    e.preventDefault(); e.stopPropagation()
    if (!dragId) return
    const z = zone(e); clearDrop()
    ws.moveNode(dragId, n.id, z)
    if (z === 'inside') { expanded.add(n.id); persistExp() }
    dragId = null; renderTree()
  })
  return row
}
function clearDrop () { document.querySelectorAll('.drop-before,.drop-after,.drop-inside').forEach(e => e.classList.remove('drop-before', 'drop-after', 'drop-inside')) }
function toggle (id, forceOpen) {
  if (forceOpen) expanded.add(id); else expanded.has(id) ? expanded.delete(id) : expanded.add(id)
  persistExp(); renderTree()
}
function newMenu (x, y, parent) {
  showMenu(x, y, [
    { label: '📁 Nova pasta', run: () => createNode('folder', parent) },
    { label: '📄 Nova página', run: () => createNode('page', parent) },
    { label: '✅ Novo quadro de tarefas', run: () => createNode('board', parent) }
  ])
}
function nodeMenu (x, y, n) {
  const items = []
  if (n.type !== 'board') items.push({ label: '📁 Nova pasta aqui', run: () => createNode('folder', n.id) }, { label: '📄 Nova página aqui', run: () => createNode('page', n.id) }, { label: '✅ Novo quadro aqui', run: () => createNode('board', n.id) }, '-')
  items.push(
    { label: '✏️ Renomear', run: () => { select(n.id); setTimeout(() => { const i = $('#title-input'); if (i) { i.focus(); i.select() } }, 30) } },
    { label: '😀 Trocar ícone', run: () => pickIcon(x, y, ic => ws.setNode(n.id, 'icon', ic)) },
    '-',
    { label: '🗑️ Excluir', danger: true, run: () => deleteNode(n) }
  )
  showMenu(x, y, items)
}
function createNode (type, parent) {
  const id = ws.addNode({ type, parent })
  if (parent) { expanded.add(parent); persistExp() }
  select(id)
  setTimeout(() => { const i = $('#title-input'); if (i) { i.focus(); i.select() } }, 30)
}
function deleteNode (n) {
  const sub = ws.children(n.id).length
  if (!confirm(`Excluir "${n.title}"${sub ? ' e tudo dentro dela' : ''}? Vale para todos os colaboradores.`)) return
  ws.trashNode(n.id)
  if (current === n.id || !ws.isVisible(current)) select(n.parent && ws.isVisible(n.parent) ? n.parent : null)
}

// ---------- VIEW PRINCIPAL ----------
function disposeView () { viewDisposers.forEach(d => { try { d() } catch {} }); viewDisposers = [] }
function select (id) {
  current = id
  if (id) localStorage.setItem('cur:' + ws.project.id, id); else localStorage.removeItem('cur:' + ws.project.id)
  ws.setPage(id)
  renderMain(); renderTree()
}
function crumbsOf (id) {
  const out = []; let n = ws.nodeData(id); let g = 0
  while (n && g++ < 50) { out.unshift(n); n = n.parent ? ws.nodeData(n.parent) : null }
  return out
}
function refreshHeader () {
  if (!ws) return
  if (current && !ws.isVisible(current)) { select(null); return }
  const cr = $('#crumbs'); if (!cr) return
  cr.innerHTML = ''
  if (!current) return
  crumbsOf(current).forEach((n, i, a) => {
    cr.append(el('span', { text: `${n.icon} ${n.title || 'Sem título'}`, style: i === a.length - 1 ? 'color:var(--text)' : 'cursor:pointer', onclick: () => i < a.length - 1 && select(n.id) }))
    if (i < a.length - 1) cr.append(' / ')
  })
  const n = ws.nodeData(current)
  const ti = $('#title-input'); if (ti && document.activeElement !== ti) ti.value = n.title
  const bi = $('#big-icon'); if (bi) bi.textContent = n.icon
}

function renderMain () {
  disposeView()
  const main = $('#main'); main.innerHTML = ''
  refreshHeader()
  const n = current ? ws.nodeData(current) : null
  if (!n) { main.append(el('div', { class: 'page' }, [el('div', { class: 'empty', text: ws.allNodes().length ? 'Selecione ou crie algo na barra lateral.' : '⏳ Sincronizando com seus amigos… (pode levar alguns segundos; o conteúdo aparece sozinho quando alguém estiver online)' })])); return }
  const head = el('div', { class: 'phead' }, [
    el('button', { class: 'bigico', id: 'big-icon', text: n.icon, onclick: e => pickIcon(e.clientX, e.clientY, ic => ws.setNode(n.id, 'icon', ic)) }),
    el('input', { id: 'title-input', placeholder: 'Sem título', value: n.title, oninput: e => ws.setNode(n.id, 'title', e.target.value) })
  ])
  const body = el('div')
  const wrap = el('div', { class: 'page' + (n.type === 'board' ? ' wide' : '') }, [head, body])
  main.append(wrap)
  if (n.type === 'page') renderPage(n.id, body, wrap)
  else if (n.type === 'folder') renderFolder(n.id, body)
  else renderBoard(n.id, body)
}

// pasta
function renderFolder (id, body) {
  const draw = () => {
    body.innerHTML = ''
    body.append(el('div', { class: 'bar' }, [
      el('button', { class: 'btn', text: '📁 Nova pasta', onclick: () => createNode('folder', id) }),
      el('button', { class: 'btn', text: '📄 Nova página', onclick: () => createNode('page', id) }),
      el('button', { class: 'btn', text: '✅ Novo quadro', onclick: () => createNode('board', id) })
    ]))
    const kids = ws.children(id)
    if (!kids.length) body.append(el('div', { class: 'empty', text: 'Pasta vazia.' }))
    const g = el('div', { class: 'grid' })
    for (const k of kids) {
      const sub = k.type === 'board' ? `${ws.boardTasks(k.id).length} tarefas` : k.type === 'folder' ? `${ws.children(k.id).length} itens` : 'Página'
      g.append(el('div', { class: 'gcard', onclick: () => { expanded.add(id); persistExp(); select(k.id) } }, [
        el('span', { class: 'gi', text: k.icon }),
        el('div', {}, [el('div', { class: 'gt', text: k.title || 'Sem título' }), el('div', { class: 'gs', text: sub })])
      ]))
    }
    body.append(g)
  }
  draw()
  const f = raf(draw)
  ws.on('tree', f); viewDisposers.push(() => ws.off('tree', f))
}

// ---------- PÁGINA (blocos) ----------
const BLOCK_TYPES = [
  ['text', '¶ Texto'], ['h1', 'H1 Título grande'], ['h2', 'H2 Título médio'], ['h3', 'H3 Título pequeno'],
  ['bullet', '• Lista'], ['todo', '☑ Tarefa'], ['quote', '❝ Citação'], ['code', '</> Código']
]
const MD = [['### ', 'h3'], ['## ', 'h2'], ['# ', 'h1'], ['- ', 'bullet'], ['* ', 'bullet'], ['[] ', 'todo'], ['> ', 'quote'], ['```', 'code']]

function renderPage (pageId, body, wrap) {
  const arr = ws.blocks(pageId)
  const list = el('div', { class: 'blocks' })
  const els = new Map()
  body.append(list)
  const pad = el('div', { class: 'pad', onclick: () => {
    const items = arr.toArray(); const last = items[items.length - 1]
    if (last && last.get('type') === 'text' && !last.get('text').length) focusBlock(items.length - 1, 'end')
    else { ws.addBlock(pageId, items.length, 'text', ''); focusBlock(items.length, 'end') }
  } })
  body.append(pad)

  const idxOf = m => arr.toArray().indexOf(m)
  function focusBlock (i, where) {
    const m = arr.get(i); if (!m) return
    const e = els.get(m.get('id')); if (!e) return
    e.ta.focus()
    const p = where === 'end' ? e.ta.value.length : where === 'start' ? 0 : where
    e.ta.setSelectionRange(p, p)
  }
  function setType (m, t) { ws.doc.transact(() => { m.set('type', t) }, LOCAL) }

  function makeBlock (m) {
    const ytext = m.get('text')
    const ta = el('textarea', { rows: 1, spellcheck: false })
    const mark = el('span', { class: 'mark' })
    const cb = el('input', { type: 'checkbox', onchange: () => ws.doc.transact(() => m.set('checked', cb.checked), LOCAL) })
    const handle = el('button', { class: 'handle', text: '⋮⋮', title: 'Opções do bloco', onclick: e => {
      const i = idxOf(m)
      showMenu(e.clientX, e.clientY, [
        ...BLOCK_TYPES.map(([t, l]) => ({ label: l, run: () => setType(m, t) })), '-',
        { label: '↑ Mover para cima', run: () => moveBlock(m, -1) },
        { label: '↓ Mover para baixo', run: () => moveBlock(m, 1) },
        { label: '🗑️ Excluir bloco', danger: true, run: () => { ws.removeBlock(pageId, i); if (!arr.length) ws.addBlock(pageId, 0) } }
      ])
    } })
    const e = el('div', { class: 'block' }, [handle, mark, cb, ta])
    const ent = { el: e, ta, mark, cb, m }
    const autosize = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px' }
    ta.addEventListener('autosize', autosize); ta.addEventListener('input', autosize)
    ent.unbind = bindTextarea(ta, ytext)
    ent.refresh = () => {
      const t = m.get('type'); const ck = !!m.get('checked')
      e.dataset.type = t; e.dataset.checked = ck
      cb.style.display = t === 'todo' ? '' : 'none'; cb.checked = ck
      mark.style.display = t === 'bullet' || t === 'quote' ? '' : 'none'
      mark.textContent = t === 'bullet' ? '•' : ''
      if (t === 'quote') mark.style.display = 'none'
      ta.placeholder = t === 'text' ? "Escreva algo, ou '/' para comandos" : t === 'h1' ? 'Título 1' : t === 'h2' ? 'Título 2' : t === 'h3' ? 'Título 3' : ''
    }
    ent.refresh()

    ta.addEventListener('input', () => {
      const t = m.get('type')
      const v = ta.value
      if (t === 'text') {
        if (v === '/') {
          const r = ta.getBoundingClientRect()
          showMenu(r.left, r.bottom + 4, BLOCK_TYPES.map(([tt, l]) => ({ label: l, run: () => { ytext.delete(0, ytext.length); ta.value = ''; setType(m, tt); ta.focus() } })))
          return
        }
        for (const [pre, nt] of MD) {
          if (v.startsWith(pre) && ta.selectionStart === pre.length) {
            ws.doc.transact(() => { ytext.delete(0, pre.length) }, LOCAL)
            ta.value = v.slice(pre.length); ta.setSelectionRange(0, 0)
            setType(m, nt); return
          }
        }
      }
    })
    ta.addEventListener('keydown', ev => {
      const t = m.get('type'); const i = idxOf(m)
      if (ev.key === 'Enter' && !ev.shiftKey && t !== 'code' && !ev.isComposing) {
        ev.preventDefault()
        const v = ta.value; const pos = ta.selectionStart
        if ((t === 'bullet' || t === 'todo' || t === 'quote') && v === '') { setType(m, 'text'); return }
        const tail = v.slice(ta.selectionEnd)
        ws.doc.transact(() => { ytext.delete(pos, ytext.length - pos) }, LOCAL)
        ta.value = v.slice(0, pos); autosize()
        ws.addBlock(pageId, i + 1, t === 'bullet' || t === 'todo' ? t : 'text', tail)
        focusBlock(i + 1, 0)
      } else if (ev.key === 'Backspace' && ta.selectionStart === 0 && ta.selectionEnd === 0) {
        if (t !== 'text') { ev.preventDefault(); setType(m, 'text') } else if (i > 0) {
          ev.preventDefault()
          const pm = arr.get(i - 1); const pt = pm.get('text'); const plen = pt.length
          ws.doc.transact(() => { if (ytext.length) pt.insert(plen, ytext.toString()); arr.delete(i, 1) }, LOCAL)
          focusBlock(i - 1, plen)
        }
      } else if (ev.key === 'ArrowUp' && ta.selectionStart === 0 && i > 0 && !ev.shiftKey) { ev.preventDefault(); focusBlock(i - 1, 'end') }
      else if (ev.key === 'ArrowDown' && ta.selectionEnd === ta.value.length && i < arr.length - 1 && !ev.shiftKey) { ev.preventDefault(); focusBlock(i + 1, 0) }
      else if (ev.key === 'Tab' && t === 'code') {
        ev.preventDefault(); const p = ta.selectionStart
        ws.doc.transact(() => { ytext.insert(p, '  ') }, LOCAL); ta.value = ytext.toString(); ta.setSelectionRange(p + 2, p + 2); autosize()
      }
    })
    return ent
  }
  function moveBlock (m, d) {
    const i = idxOf(m); const j = i + d
    if (j < 0 || j >= arr.length) return
    const t = m.get('text').toString(); const type = m.get('type'); const ck = m.get('checked')
    ws.doc.transact(() => { arr.delete(i, 1) }, LOCAL)
    const nm = ws.addBlock(pageId, j, type, t)
    if (ck) ws.doc.transact(() => nm.set('checked', true), LOCAL)
  }

  function reconcile () {
    const items = arr.toArray(); const seen = new Set(items.map(m => m.get('id')))
    for (const [bid, e] of els) if (!seen.has(bid)) { e.unbind(); e.el.remove(); els.delete(bid) }
    items.forEach((m, i) => {
      const bid = m.get('id'); let e = els.get(bid)
      if (!e) { e = makeBlock(m); els.set(bid, e) }
      const cur = list.children[i]
      if (cur !== e.el) {
        const had = document.activeElement === e.ta
        const s = [e.ta.selectionStart, e.ta.selectionEnd]
        list.insertBefore(e.el, cur || null)
        if (had) { e.ta.focus(); e.ta.setSelectionRange(...s) }
      }
    })
    setTimeout(() => els.forEach(e => e.ta.dispatchEvent(new Event('autosize'))), 0)
  }
  const obs = events => {
    let structural = false
    for (const ev of events) {
      if (ev.target === arr) structural = true
      else if (ev.target instanceof Object && ev.path && ev.path.length === 1 && ev.target.constructor.name === 'YMap') {
        const m = arr.get(ev.path[0]); const e = m && els.get(m.get('id')); if (e) e.refresh()
      }
    }
    if (structural) reconcile()
  }
  arr.observeDeep(obs)
  viewDisposers.push(() => { arr.unobserveDeep(obs); els.forEach(e => e.unbind()) })
  if (!arr.length) ws.addBlock(pageId, 0)
  reconcile()
}

// ---------- QUADRO DE TAREFAS ----------
function renderBoard (boardId, body) {
  let view = localStorage.getItem('bv:' + boardId) || 'kanban'
  let filter = 'all'
  const members = () => { const a = []; ws.members.forEach((v, k) => a.push({ id: k, ...v })); return a }
  const mem = id => members().find(m => m.id === id)
  const draw = () => {
    body.innerHTML = ''
    const fsel = el('select', { onchange: e => { filter = e.target.value; draw() } }, [
      el('option', { value: 'all', text: 'Todos' }), el('option', { value: 'me', text: 'Minhas tarefas' }),
      ...members().map(m => el('option', { value: m.id, text: m.name }))
    ])
    fsel.value = filter
    body.append(el('div', { class: 'bar' }, [
      el('div', { class: 'seg' }, [
        el('button', { class: view === 'kanban' ? 'on' : '', text: '▦ Quadro', onclick: () => { view = 'kanban'; localStorage.setItem('bv:' + boardId, view); draw() } }),
        el('button', { class: view === 'list' ? 'on' : '', text: '☰ Lista', onclick: () => { view = 'list'; localStorage.setItem('bv:' + boardId, view); draw() } })
      ]),
      el('span', { class: 'dim', text: 'Responsável:' }), fsel
    ]))
    let tasks = ws.boardTasks(boardId)
    if (filter === 'me') tasks = tasks.filter(t => t.assignee === settings.profile.id)
    else if (filter !== 'all') tasks = tasks.filter(t => t.assignee === filter)
    body.append(view === 'kanban' ? kanban(tasks) : listView(tasks))
  }
  const dueChip = t => {
    if (!t.due) return null
    const late = t.status !== 'done' && t.due < new Date().toISOString().slice(0, 10)
    return el('span', { class: 'chip' + (late ? ' late' : ''), text: '📅 ' + t.due.split('-').reverse().slice(0, 2).join('/') })
  }
  const prioChip = t => el('span', { class: 'chip ' + t.priority, text: PRIORITIES.find(p => p.id === t.priority).label })

  function kanban (tasks) {
    const k = el('div', { class: 'kanban' })
    for (const st of STATUSES) {
      const colTasks = tasks.filter(t => t.status === st.id)
      const col = el('div', { class: 'col' })
      col.append(el('h4', {}, [el('span', { class: 'pill', style: `background:${st.color}` }), el('span', { text: st.label }), el('span', { class: 'cnt', text: colTasks.length })]))
      const cards = el('div')
      for (const t of colTasks) {
        const a = mem(t.assignee)
        const card = el('div', { class: 'tcard', draggable: true, 'data-id': t.id, onclick: () => openTask(t.id) }, [
          el('div', { class: 'tt', text: t.title || 'Sem título' }),
          el('div', { class: 'tmeta' }, [prioChip(t), dueChip(t), a && avatar(a, 20)])
        ])
        card.addEventListener('dragstart', e => { e.dataTransfer.setData('text/plain', t.id); card.classList.add('dragging') })
        card.addEventListener('dragend', () => card.classList.remove('dragging'))
        cards.append(card)
      }
      col.append(cards)
      col.addEventListener('dragover', e => { e.preventDefault(); col.classList.add('over') })
      col.addEventListener('dragleave', e => { if (!col.contains(e.relatedTarget)) col.classList.remove('over') })
      col.addEventListener('drop', e => {
        e.preventDefault(); col.classList.remove('over')
        const id = e.dataTransfer.getData('text/plain'); if (!id || !ws.tasks.get(id)) return
        let before = null
        for (const c of cards.children) { const r = c.getBoundingClientRect(); if (e.clientY < r.top + r.height / 2 && c.dataset.id !== id) { before = c.dataset.id; break } }
        ws.moveTask(id, st.id, before)
      })
      const add = el('button', { class: 'addt', text: '+ Nova tarefa' })
      add.onclick = () => {
        const inp = el('input', { class: 'newt', placeholder: 'Título e Enter…' })
        add.replaceWith(inp); inp.focus()
        const done = save => { const v = inp.value.trim(); if (save && v) { inp.remove(); ws.addTask(boardId, st.id, v) } else draw() }
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') done(true); else if (e.key === 'Escape') done(false) })
        inp.addEventListener('blur', () => { if (inp.isConnected) done(false) })
      }
      col.append(add)
      k.append(col)
    }
    return k
  }
  function listView (tasks) {
    const tb = el('table', { class: 'list' }, [el('thead', {}, [el('tr', {}, ['Tarefa', 'Status', 'Prioridade', 'Responsável', 'Prazo'].map(h => el('th', { text: h })))])])
    const tbody = el('tbody')
    const sel = (opts, val, fn) => { const s = el('select', { onchange: e => fn(e.target.value) }, opts.map(o => el('option', { value: o[0], text: o[1] }))); s.value = val; return s }
    for (const t of tasks.slice().sort((a, b) => STATUSES.findIndex(s => s.id === a.status) - STATUSES.findIndex(s => s.id === b.status) || a.order - b.order)) {
      tbody.append(el('tr', {}, [
        el('td', { class: 'tl', text: t.title || 'Sem título', onclick: () => openTask(t.id) }),
        el('td', {}, sel(STATUSES.map(s => [s.id, s.label]), t.status, v => ws.moveTask(t.id, v))),
        el('td', {}, sel(PRIORITIES.map(s => [s.id, s.label]), t.priority, v => ws.setTask(t.id, 'priority', v))),
        el('td', {}, sel([['', '—'], ...members().map(m => [m.id, m.name])], t.assignee, v => ws.setTask(t.id, 'assignee', v))),
        el('td', {}, el('input', { type: 'date', value: t.due, onchange: e => ws.setTask(t.id, 'due', e.target.value) }))
      ]))
    }
    tb.append(tbody)
    const add = el('input', { class: 'field', placeholder: '+ Nova tarefa (Enter)', style: 'margin-top:12px;max-width:420px', onkeydown: e => { if (e.key === 'Enter' && e.target.value.trim()) ws.addTask(boardId, 'todo', e.target.value.trim()) } })
    return el('div', {}, [tb, add])
  }
  draw()
  const f = raf(draw)
  const guard = () => { if (!document.querySelector('.newt') && !(document.activeElement && document.activeElement.closest && document.activeElement.closest('table.list'))) f() }
  ws.tasks.observeDeep(guard); ws.members.observe(guard)
  viewDisposers.push(() => { ws.tasks.unobserveDeep(guard); ws.members.unobserve(guard) })
}

function openTask (id) {
  const m = ws.tasks.get(id); if (!m) return
  modal((box, close, disposers) => {
    const t = ws.taskData(id)
    const title = el('input', { class: 'tin', value: t.title, placeholder: 'Título da tarefa', oninput: e => ws.setTask(id, 'title', e.target.value) })
    const mems = []; ws.members.forEach((v, k) => mems.push([k, v.name]))
    const sel = (opts, val, key) => { const s = el('select', { onchange: e => ws.setTask(id, key, e.target.value) }, opts.map(o => el('option', { value: o[0], text: o[1] }))); s.value = val; return s }
    const desc = el('textarea', { class: 'desc', placeholder: 'Descrição, critérios de aceite, links…' })
    disposers.push(bindTextarea(desc, ws.taskDesc(id)))
    box.append(title, el('div', { class: 'props' }, [
      el('label', { text: 'Status' }), sel(STATUSES.map(s => [s.id, s.label]), t.status, 'status'),
      el('label', { text: 'Prioridade' }), sel(PRIORITIES.map(s => [s.id, s.label]), t.priority, 'priority'),
      el('label', { text: 'Responsável' }), sel([['', '— ninguém —'], ...mems], t.assignee, 'assignee'),
      el('label', { text: 'Prazo' }), el('input', { type: 'date', class: 'field', value: t.due, onchange: e => ws.setTask(id, 'due', e.target.value) })
    ]), el('label', { class: 'dim', text: 'Descrição' }), desc,
    el('div', { class: 'row', style: 'margin-top:14px;justify-content:space-between' }, [
      el('button', { class: 'btn danger', text: '🗑️ Excluir', onclick: () => { if (confirm('Excluir tarefa?')) { ws.setTask(id, 'trashed', true); close() } } }),
      el('button', { class: 'btn primary', text: 'Fechar', onclick: close })
    ]))
    title.focus()
  })
}

window.addEventListener('beforeunload', () => { if (ws) ws.saveNow() })
main()
