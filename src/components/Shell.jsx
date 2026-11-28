// Workspace screen: sidebar (people + tree) + top bar + content of the open item (or Settings).
import React, { useEffect, useState } from 'react'
import { A } from '../lib/appdata'
import Team from './Team'
import { useConfig, useT, useUI, useWsEvent } from '../hooks'
import { Avatar, IconPickerContent } from './overlays'
import Tree from './Tree'
import NodeView from './NodeView'
import Settings from './Settings'

export default function Shell ({ ws, onLeave }) {
  const t = useT()
  const ui = useUI()
  const { config } = useConfig()
  useWsEvent(ws, ['tree', 'status', 'members', 'meta'])
  const pid = ws.project.id
  useEffect(() => { if (ws.meta.get('name')) ws.project.name = ws.name }, [ws, ws.name])
  const [current, setCurrent] = useState(() => localStorage.getItem('cur:' + pid))
  const [expanded, setExpanded] = useState(() => { try { return new Set(JSON.parse(localStorage.getItem('exp:' + pid) || '[]')) } catch { return new Set() } })
  const [view, setView] = useState('node') // 'node' | 'settings'
  const [focusId, setFocusId] = useState(null) // item whose title input should receive focus

  const node = current && ws.isVisible(current) ? ws.nodeData(current) : null

  const select = id => {
    setCurrent(id); setView('node'); ws.setPage(id)
    if (id) localStorage.setItem('cur:' + pid, id); else localStorage.removeItem('cur:' + pid)
  }
  const setExp = fn => setExpanded(prev => { const n = new Set(prev); fn(n); localStorage.setItem('exp:' + pid, JSON.stringify([...n])); return n })

  // initial selection / when content arrives through sync
  useEffect(() => {
    if (!node) { const first = ws.children(null)[0]; if (first) select(first.id); else ws.setPage(null) } else ws.setPage(current)
  })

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
  const newMenu = (x, y, parent) => ui.showMenu(x, y, [
    { label: t('menu.newFolder'), run: () => createNode('folder', parent) },
    { label: t('menu.newPage'), run: () => createNode('page', parent) },
    { label: t('menu.newBoard'), run: () => createNode('board', parent) }
  ])
  const pickIcon = (x, y, id) => ui.showMenu(x, y, [], <IconPickerContent onPick={ic => { ui.closeMenu(); ws.setNode(id, 'icon', ic) }} />)
  const nodeMenu = (x, y, n) => {
    const items = []
    if (n.type !== 'board') items.push(
      { label: t('menu.newFolderHere'), run: () => createNode('folder', n.id) },
      { label: t('menu.newPageHere'), run: () => createNode('page', n.id) },
      { label: t('menu.newBoardHere'), run: () => createNode('board', n.id) }, '-')
    items.push(
      { label: t('menu.rename'), run: () => { select(n.id); setFocusId(n.id) } },
      { label: t('menu.icon'), run: () => pickIcon(x, y, n.id) }, '-',
      { label: t('menu.delete'), danger: true, run: () => deleteNode(n) })
    ui.showMenu(x, y, items)
  }
  const ctx = { ws, current, select, expanded, setExp, createNode, newMenu, nodeMenu, pickIcon, focusId, clearFocus: () => setFocusId(null) }

  return (
    <div className="ws">
      <Sidebar {...ctx} onLeave={onLeave} onSettings={() => setView('settings')} settingsOpen={view === 'settings'} />
      <div className="mainwrap">
        <Topbar ws={ws} node={view === 'node' ? node : null} select={select} onInvite={() => ui.openModal(close => <Team ws={ws} close={close} />)} />
        <div className="main">
          {view === 'settings'
            ? <Settings ws={ws} onBack={() => setView('node')} />
            : <NodeView key={node ? node.id : 'none'} {...ctx} node={node} />}
        </div>
      </div>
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

function Sidebar ({ ws, onLeave, onSettings, settingsOpen, createNode, newMenu, ...tree }) {
  const t = useT()
  const { config } = useConfig()
  const profile = A.settings.profile
  const online = ws.online
  const onlineIds = new Set(online.map(u => u.id))
  const known = []
  ws.members.forEach((v, k) => { if (k !== profile.id) known.push({ id: k, name: v.name, color: v.color }) })
  known.sort((x, y) => (onlineIds.has(y.id) - onlineIds.has(x.id)) || x.name.localeCompare(y.name))
  return (
    <div className="side">
      <div className="side-head"><span>📚</span><span className="nm">{ws.name}</span></div>
      {config.showPeopleSection && <>
        <div className="sec-label">{t('sec.people')}</div>
        <div className="people">
          <Person u={profile} label={t('people.you')} on />
          {known.map(u => { const o = online.find(x => x.id === u.id); const pg = o && o.page && ws.nodeData(o.page); return <Person key={u.id} u={u} on={!!o} label={pg ? '· ' + pg.title : ''} /> })}
          {!known.length && <div className="dim small" style={{ padding: '2px 6px' }}>{t('people.alone')}</div>}
        </div>
      </>}
      <div className="sec-label">{t('sec.pages')}</div>
      <Tree ws={ws} online={online} createNode={createNode} newMenu={newMenu} {...tree} />
      <div className="side-foot">
        <button className="btn" onClick={() => createNode('folder', null)}>{t('btn.folder')}</button>
        <button className="btn" onClick={() => createNode('page', null)}>{t('btn.page')}</button>
        <button className="btn" onClick={() => createNode('board', null)}>{t('btn.tasks')}</button>
        <button className={'btn' + (settingsOpen ? ' primary' : '')} style={{ flexBasis: '48%' }} onClick={onSettings}>{t('btn.settings')}</button>
        <button className="btn" style={{ flexBasis: '48%' }} onClick={onLeave}>{t('btn.projects')}</button>
      </div>
    </div>
  )
}

function Topbar ({ ws, node, select, onInvite }) {
  const t = useT()
  const online = ws.online
  const n = ws.status.connections
  const crumbs = []
  let c = node; let g = 0
  while (c && g++ < 50) { crumbs.unshift(c); c = c.parent ? ws.nodeData(c.parent) : null }
  return (
    <div className="topbar">
      <div className="crumbs">
        {crumbs.map((x, i) => (
          <React.Fragment key={x.id}>
            <span style={i === crumbs.length - 1 ? { color: 'var(--text)' } : { cursor: 'pointer' }} onClick={() => i < crumbs.length - 1 && select(x.id)}>{x.icon} {x.title || t('common.untitled')}</span>
            {i < crumbs.length - 1 && ' / '}
          </React.Fragment>
        ))}
      </div>
      <div className="presence">{online.map(u => <Avatar key={u.id} user={u} />)}</div>
      <div className="status" title={ws.saveError || ws.status.error || (n ? t('status.tipOn') : t('status.tipOff'))}>
        <i className={n ? 'on' : ''} /><span>{t('secure.state.' + ws.status.state)}</span>
        {(ws.saveError || ws.status.error) && <span role="alert" aria-label={t('secure.error')}>?</span>}
      </div>
      <button className="btn primary" onClick={onInvite}>{t('secure.team')}</button>
    </div>
  )
}
