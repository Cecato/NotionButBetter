// Workspace screen: sidebar (nav, favorites, tree, people) + top bar (breadcrumbs, actions) + content of the open item (or Settings).
import React, { useEffect, useRef, useState } from 'react'
import fs from 'fs'
import { clipboard } from 'electron'
import {
  ArrowDown, ArrowLeft, ArrowUp, Bookmark, ChevronsUpDown, Copy, Download, Expand, FilePlus, FolderInput, History, House, ImagePlus, LayoutTemplate,
  Lock, MoreHorizontal, PanelLeftClose, PanelLeftOpen, Pencil, Plus, Search, Settings2, Share2, SquarePen, Star, Trash2, Unlock
} from 'lucide-react'
import { A, saveSettings, ensureFileName } from '../lib/appdata'
import { useConfig, useT, useUI, useWsEvent } from '../hooks'
import { Avatar, IconPickerContent } from './overlays'
import Tree from './Tree'
import NodeView from './NodeView'
import Settings from './Settings'
import {
  CoverDialog, DiscussionDialog, HelpDialog, HistoryDialog, ImportExportDialog, PagePicker, QuickDialog, SearchDialog, TemplatesDialog, TrashDialog
} from './Dialogs'

const plain = s => s.replace(/^[^\p{L}\p{N}]+/u, '')
const ls = (k, d) => { try { return localStorage.getItem(k) ?? d } catch { return d } }

export default function Shell ({ ws, onLeave }) {
  const t = useT()
  const ui = useUI()
  const { config } = useConfig()
  useWsEvent(ws, ['tree', 'awareness', 'peers', 'members', 'meta', 'change'])
  const pid = ws.project.id
  const [current, setCurrent] = useState(() => localStorage.getItem('cur:' + pid))
  const [expanded, setExpanded] = useState(() => { try { return new Set(JSON.parse(localStorage.getItem('exp:' + pid) || '[]')) } catch { return new Set() } })
  const [view, setView] = useState('node') // 'node' | 'settings'
  const [focusId, setFocusId] = useState(null) // item whose title input should receive focus
  const [sideOpen, setSideOpen] = useState(() => innerWidth > 760)
  const [sideW, setSideW] = useState(() => Number(ls('sw', 0)) || null)

  const node = current && ws.isVisible(current) ? ws.nodeData(current) : null

  const select = id => {
    setCurrent(id); setView('node'); ws.setPage(id)
    if (id) localStorage.setItem('cur:' + pid, id); else localStorage.removeItem('cur:' + pid)
    if (id && innerWidth < 761) setSideOpen(false)
  }
  const setExp = fn => setExpanded(prev => { const n = new Set(prev); fn(n); localStorage.setItem('exp:' + pid, JSON.stringify([...n])); return n })

  // initial selection / when content arrives through sync
  useEffect(() => {
    if (!node) { const first = ws.children(null)[0]; if (first) select(first.id); else ws.setPage(null) } else ws.setPage(current)
  })

  // debugging hook: window.__ws in the console / via CDP
  useEffect(() => { window.__ws = ws; return () => { delete window.__ws } }, [ws])

  // version history: snapshot the open page now and then (only when its content changed)
  useEffect(() => {
    if (!node || node.type !== 'page') return
    const id = setInterval(() => ws.snapshot(node.id), 60 * 1000)
    return () => { clearInterval(id); try { ws.snapshot(node.id) } catch {} }
  }, [node && node.id])

  // save on close, file toasts, rename the default file once the real project name arrives
  useEffect(() => {
    const onUnload = () => ws.saveNow()
    const onMerged = () => ui.toast(t('toast.fileMerged'))
    const onErr = () => ui.toast(t('toast.saveError', { error: ws.saveError }))
    const onMeta = () => {
      const nm = ws.meta.get('name'); const p = ws.project
      if (nm && p.name !== nm) { p.name = nm; saveSettings() }
      if (nm && p.unnamed) {
        const old = p.file; const tmp = { id: p.id, name: nm }
        ensureFileName(tmp)
        try { ws.moveFileTo(tmp.file); try { fs.unlinkSync(old) } catch {} delete p.unnamed; saveSettings() } catch (e) { console.error(e) }
      }
    }
    window.addEventListener('beforeunload', onUnload)
    ws.on('fileMerged', onMerged); ws.on('saveError', onErr); ws.on('meta', onMeta); onMeta()
    return () => { window.removeEventListener('beforeunload', onUnload); ws.off('fileMerged', onMerged); ws.off('saveError', onErr); ws.off('meta', onMeta) }
  }, [ws])

  const createNode = (type, parent) => {
    const id = ws.addNode({ type, parent })
    if (parent) setExp(s => s.add(parent))
    select(id); setFocusId(id)
  }
  const deleteNode = n => {
    const hasKids = ws.children(n.id).length > 0
    if (config.confirmDelete && !confirm(t(hasKids ? 'confirm.deleteNodeKids' : 'confirm.deleteNode', { title: n.title }))) return
    ws.trashNode(n.id)
    if (current === n.id) select(n.parent && ws.isVisible(n.parent) ? n.parent : null)
  }
  const dlg = render => ui.openModal(close => render(close))
  const openSearch = () => dlg(close => <SearchDialog ws={ws} close={close} select={select} commands={[
    { label: t('cmd.newPage'), run: () => createNode('page', null) },
    { label: t('cmd.settings'), run: () => setView('settings') },
    { label: t('cmd.templates'), run: () => openTemplates() },
    { label: t('cmd.trash'), run: () => openTrash() }
  ]} />)
  const openTemplates = () => dlg(close => <TemplatesDialog ws={ws} close={close} select={select} onNew={() => createNode('page', null)} />)
  const openTrash = () => dlg(close => <TrashDialog ws={ws} close={close} />)

  // global shortcuts
  useEffect(() => {
    const key = e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch() }
      if ((e.ctrlKey || e.metaKey) && e.key === '\\') { e.preventDefault(); setSideOpen(v => !v) }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const newMenu = (x, y, parent) => ui.showMenu(x, y, [
    { label: t('menu.newFolder'), run: () => createNode('folder', parent) },
    { label: t('menu.newPage'), run: () => createNode('page', parent) },
    { label: t('menu.newBoard'), run: () => createNode('board', parent) },
    { label: t('menu.newDatabase'), run: () => createNode('database', parent) }
  ])
  const pickIcon = (x, y, id) => ui.showMenu(x, y, [], <IconPickerContent onPick={ic => { ui.closeMenu(); ws.setNode(id, 'icon', ic) }} />)
  const duplicate = n => { const id = ws.duplicateNode(n.id, undefined, t('menu.copySuffix')); if (id) select(id) }
  const movePicker = n => dlg(close => <PagePicker ws={ws} title={t('move.title')} close={close} exclude={n.id} rootOption onPick={target => { if (target) { ws.moveNode(n.id, target, 'inside'); setExp(s => s.add(target)) } else ws.moveNode(n.id, null) }} />)
  const nodeMenu = (x, y, n) => {
    const items = []
    if (n.type !== 'board' && n.type !== 'database') items.push(
      { label: t('menu.newFolderHere'), run: () => createNode('folder', n.id) },
      { label: t('menu.newPageHere'), run: () => createNode('page', n.id) },
      { label: t('menu.newBoardHere'), run: () => createNode('board', n.id) },
      { label: t('menu.newDatabaseHere'), run: () => createNode('database', n.id) }, '-')
    items.push(
      { label: t('menu.rename'), run: () => { select(n.id); setFocusId(n.id) } },
      { label: t('menu.icon'), run: () => pickIcon(x, y, n.id) },
      { label: t('menu.duplicate'), run: () => duplicate(n) },
      { label: t('menu.moveTo'), run: () => movePicker(n) },
      { label: n.favorite ? t('menu.unfavorite') : t('menu.favorite'), run: () => ws.setNode(n.id, 'favorite', !n.favorite) }, '-',
      { label: t('menu.delete'), danger: true, run: () => deleteNode(n) })
    ui.showMenu(x, y, items)
  }
  const ctx = { ws, current, select, expanded, setExp, createNode, newMenu, nodeMenu, pickIcon, focusId, clearFocus: () => setFocusId(null) }

  // page "⋯" menu (top bar)
  const pageMenu = e => {
    const r = e.currentTarget.getBoundingClientRect(); const n = node; if (!n) return
    const I = (Icon, label, run, danger) => ({ label: <span className="mi"><Icon size={16} />{label}</span>, run, danger })
    ui.showMenu(r.right - 220, r.bottom + 4, [
      ...(n.type !== 'board' && n.type !== 'database' ? [I(FilePlus, t('menu.newSubpage'), () => createNode('page', n.id))] : []),
      I(Copy, t('menu.duplicate'), () => duplicate(n)),
      I(FolderInput, t('menu.moveTo'), () => movePicker(n)),
      I(ArrowUp, t('menu.moveUp'), () => ws.shiftNode(n.id, -1)),
      I(ArrowDown, t('menu.moveDown'), () => ws.shiftNode(n.id, 1)), '-',
      I(ImagePlus, t('menu.cover'), () => dlg(close => <CoverDialog ws={ws} id={n.id} close={close} />)),
      I(Pencil, t('menu.icon'), () => pickIcon(r.left, r.bottom, n.id)),
      I(Expand, t('menu.wide'), () => ws.setNode(n.id, 'wide', !n.wide)),
      ...(n.type === 'page' ? [I(n.locked ? Unlock : Lock, n.locked ? t('menu.unlock') : t('menu.lock'), () => ws.setNode(n.id, 'locked', !n.locked))] : []),
      I(Bookmark, n.template ? t('menu.unTemplate') : t('menu.asTemplate'), () => ws.setNode(n.id, 'template', !n.template)),
      I(Pencil, t('menu.quick'), () => dlg(close => <QuickDialog ws={ws} id={n.id} close={close} />)),
      ...(n.type === 'page' ? [I(History, t('menu.history'), () => dlg(close => <HistoryDialog ws={ws} id={n.id} close={close} select={select} />))] : []),
      I(Download, t('menu.importExport'), () => dlg(close => <ImportExportDialog ws={ws} id={n.id} close={close} select={select} />)), '-',
      I(Trash2, t('menu.delete'), () => deleteNode(n), true)
    ])
  }

  const resize = e => {
    const el = e.currentTarget; el.setPointerCapture(e.pointerId)
    const move = ev => { const w = Math.min(460, Math.max(200, ev.clientX)); setSideW(w); localStorage.setItem('sw', String(w)) }
    const end = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', end) }
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', end)
  }

  return (
    <div className="ws" style={sideW ? { '--sidebar-w': sideW + 'px' } : undefined}>
      {sideOpen && <>
        <div className="mobileShade" onClick={() => setSideOpen(false)} />
        <Sidebar {...ctx} onLeave={onLeave} onSettings={() => setView('settings')} settingsOpen={view === 'settings'} onSearch={openSearch}
          onTemplates={openTemplates} onTrash={openTrash} collapse={() => setSideOpen(false)} onResize={resize}
          onHome={() => { const f = ws.children(null)[0]; if (f) select(f.id) }} onNewPage={() => createNode('page', null)} />
      </>}
      <div className="mainwrap">
        <Topbar ws={ws} node={view === 'node' ? node : null} select={select} sideOpen={sideOpen} openSide={() => setSideOpen(true)}
          onInvite={() => dlg(close => <InviteModal ws={ws} close={close} />)} onMenu={pageMenu} onSearch={openSearch}
          onDiscuss={() => node && dlg(close => <DiscussionDialog ws={ws} id={node.id} close={close} select={select} />)} />
        <div className="main">
          {view === 'settings'
            ? <Settings ws={ws} onBack={() => setView('node')} />
            : <NodeView key={node ? node.id : 'none'} {...ctx} node={node} dlg={dlg} />}
        </div>
      </div>
      <button className="help" title={t('help.title')} onClick={() => dlg(close => <HelpDialog close={close} />)}>?</button>
    </div>
  )
}

function Person ({ u, label, on }) {
  return (
    <div className={'person' + (on ? '' : ' off')}>
      <Avatar user={u} /><span className="pn">{u.name}</span>{label && <span className="pl">{label}</span>}<i className={'pdot' + (on ? ' on' : '')} />
    </div>
  )
}

function Sidebar ({ ws, onLeave, onSettings, settingsOpen, onSearch, onTemplates, onTrash, collapse, onResize, onHome, onNewPage, createNode, newMenu, ...tree }) {
  const t = useT()
  const { config } = useConfig()
  const profile = A.settings.profile
  const online = ws.online
  const onlineIds = new Set(online.map(u => u.id))
  const known = []
  ws.members.forEach((v, k) => { if (k !== profile.id) known.push({ id: k, name: v.name, color: v.color }) })
  known.sort((x, y) => (onlineIds.has(y.id) - onlineIds.has(x.id)) || x.name.localeCompare(y.name))
  const favorites = ws.allNodes().filter(n => n.favorite && !n.trashed && ws.isVisible(n.id))
  const n = ws.peerCount
  return (
    <aside className="side">
      <div className="brand">
        <button onClick={onSettings} title={t('btn.settings')}>
          <span className="logo">📚</span><b className="nm">{ws.name}</b><ChevronsUpDown size={13} />
        </button>
        <button className="tool" title={t('side.collapse')} onClick={collapse}><PanelLeftClose size={17} /></button>
      </div>
      <div className="sideScroll">
        <nav>
          <button onClick={onSearch}><Search />{t('side.search')}<kbd>Ctrl K</kbd></button>
          <button onClick={onHome}><House />{t('side.home')}</button>
          <button onClick={onNewPage}><SquarePen />{t('side.newPage')}</button>
        </nav>
        {config.showPeopleSection && <section>
          <h4>{t('sec.people')}</h4>
          <div className="people">
            <Person u={profile} label={t('people.you')} on />
            {known.map(u => { const o = online.find(x => x.id === u.id); const pg = o && o.page && ws.nodeData(o.page); return <Person key={u.id} u={u} on={!!o} label={pg ? '· ' + pg.title : ''} /> })}
            {!known.length && <div className="dim small" style={{ padding: '2px 8px' }}>{t('people.alone')}</div>}
          </div>
        </section>}
        {favorites.length > 0 && <section>
          <h4>{t('side.favorites')}</h4>
          {favorites.map(f => (
            <div key={f.id} className={'sideRow' + (f.id === tree.current ? ' current' : '')} onClick={() => tree.select(f.id)}>
              <span className="ico">{f.icon}</span><span className="tt">{f.title || t('common.untitled')}</span>
            </div>
          ))}
        </section>}
        <section className="treeSec">
          <h4>{t('sec.pages')}<button className="tool" title={t('tree.newInside')} onClick={e => newMenu(e.clientX, e.clientY, null)}><Plus size={14} /></button></h4>
          <Tree ws={ws} online={online} createNode={createNode} newMenu={newMenu} {...tree} />
        </section>
        <div className="sideUtilities">
          <nav>
            <button onClick={onTemplates}><LayoutTemplate />{t('side.templates')}</button>
            <button className={settingsOpen ? 'current' : ''} onClick={onSettings}><Settings2 />{plain(t('btn.settings'))}</button>
            <button onClick={onTrash}><Trash2 />{t('side.trash')}</button>
          </nav>
        </div>
      </div>
      <div className="sideFoot">
        <div>
          <strong>{n ? t('status.online', { n: online.length || n }) : (ws.netReady ? t('status.waiting') : t('status.connecting'))}</strong>
          <small><i className={n ? 'on' : ''} /> {n ? t('status.tipOn') : t('side.local')}</small>
        </div>
        <button className="tool" title={t('btn.projects')} onClick={onLeave}><ArrowLeft size={17} /></button>
      </div>
      <div className="resize" onPointerDown={onResize} />
    </aside>
  )
}

function Topbar ({ ws, node, select, sideOpen, openSide, onInvite, onMenu, onSearch, onDiscuss }) {
  const t = useT()
  const online = ws.online
  const crumbs = []
  let c = node && node.parent ? ws.nodeData(node.parent) : null; let g = 0
  while (c && g++ < 50) { crumbs.unshift(c); c = c.parent ? ws.nodeData(c.parent) : null }
  const nc = node ? ws.comments.size && ws.pageComments(node.id).filter(x => !x.resolved).length : 0
  return (
    <header className="topbar">
      <div className="crumbs">
        {!sideOpen && <button className="tool" title={t('side.open')} onClick={openSide}><PanelLeftOpen size={18} /></button>}
        <button onClick={onSearch}>{ws.name}</button>
        {crumbs.map(x => <span key={x.id}><span className="sep">›</span><button onClick={() => select(x.id)}>{x.icon} {x.title || t('common.untitled')}</button></span>)}
        {node && <span><span className="sep">›</span><span className="currentCrumb">{node.icon} {node.title || t('common.untitled')}</span></span>}
      </div>
      <div className="topActions">
        <div className="presence">{online.map(u => <Avatar key={u.id} user={u} />)}</div>
        {node && <button className="tool" title={t('disc.title')} onClick={onDiscuss}><Bookmark size={16} />{nc > 0 && <span className="badge">{nc}</span>}</button>}
        <button className="share" onClick={onInvite}><Share2 size={14} />{plain(t('btn.invite'))}</button>
        {node && <button className="tool" title={node.favorite ? t('menu.unfavorite') : t('menu.favorite')} onClick={() => ws.setNode(node.id, 'favorite', !node.favorite)}><Star size={18} className={node.favorite ? 'gold' : ''} /></button>}
        {node && <button className="tool" title={t('tree.options')} onClick={onMenu}><MoreHorizontal size={20} /></button>}
      </div>
    </header>
  )
}

function InviteModal ({ ws, close }) {
  const t = useT()
  const ui = useUI()
  const code = 'nbb-' + ws.project.key
  return <>
    <h2>{t('invite.title')}</h2>
    <div className="dim">{t('invite.text')}</div>
    <div className="code">{code}</div>
    <div className="row">
      <button className="btn primary" onClick={() => { clipboard.writeText(code); ui.toast(t('invite.copied')) }}>{t('invite.copy')}</button>
      <button className="btn" onClick={close}>{t('common.close')}</button>
    </div>
    <p className="dim small">{t('invite.warn')}</p>
  </>
}
