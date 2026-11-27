// Tela do workspace: barra lateral (pessoas + árvore) + topo + conteúdo do item aberto (ou Configurações).
import React, { useEffect, useRef, useState } from 'react'
import fs from 'fs'
import path from 'path'
import { clipboard } from 'electron'
import { A, saveSettings, ensureFileName, reveal, openDialog, saveDialog, NBB_FILTER } from '../lib/appdata'
import { useConfig, useUI, useWsEvent } from '../hooks'
import { Avatar, IconPickerContent } from './overlays'
import Tree from './Tree'
import NodeView from './NodeView'
import Settings from './Settings'

export default function Shell ({ ws, onLeave }) {
  const ui = useUI()
  const { config } = useConfig()
  useWsEvent(ws, ['tree', 'awareness', 'peers', 'members', 'meta'])
  const pid = ws.project.id
  const [current, setCurrent] = useState(() => localStorage.getItem('cur:' + pid))
  const [expanded, setExpanded] = useState(() => { try { return new Set(JSON.parse(localStorage.getItem('exp:' + pid) || '[]')) } catch { return new Set() } })
  const [view, setView] = useState('node') // 'node' | 'settings'
  const [focusId, setFocusId] = useState(null) // item cujo título deve receber foco

  const node = current && ws.isVisible(current) ? ws.nodeData(current) : null

  const select = id => {
    setCurrent(id); setView('node'); ws.setPage(id)
    if (id) localStorage.setItem('cur:' + pid, id); else localStorage.removeItem('cur:' + pid)
  }
  const setExp = fn => setExpanded(prev => { const n = new Set(prev); fn(n); localStorage.setItem('exp:' + pid, JSON.stringify([...n])); return n })

  // seleção inicial / quando o conteúdo chega por sync
  useEffect(() => {
    if (!node) { const first = ws.children(null)[0]; if (first) select(first.id); else ws.setPage(null) } else ws.setPage(current)
  })

  // salvar ao fechar, avisos de arquivo, renomear arquivo padrão quando o nome real chegar
  useEffect(() => {
    const onUnload = () => ws.saveNow()
    const onMerged = () => ui.toast('Arquivo do projeto mudou no disco — mesclado')
    const onErr = () => ui.toast('⚠️ Erro ao salvar o arquivo: ' + ws.saveError)
    const onMeta = () => {
      const nm = ws.meta.get('name'); const p = ws.project
      if (nm && p.name !== nm) { p.name = nm; saveSettings() }
      if (nm && path.basename(p.file).startsWith('Projeto compartilhado-') && path.dirname(p.file) === A.docsDir) {
        const old = p.file; const tmp = { id: p.id, name: nm }
        ensureFileName(tmp)
        try { ws.moveFileTo(tmp.file); try { fs.unlinkSync(old) } catch {} saveSettings() } catch (e) { console.error(e) }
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
    const sub = ws.children(n.id).length
    if (config.confirmDelete && !confirm(`Excluir "${n.title}"${sub ? ' e tudo dentro dela' : ''}? Vale para todos os colaboradores.`)) return
    ws.trashNode(n.id)
    if (current === n.id) select(n.parent && ws.isVisible(n.parent) ? n.parent : null)
  }
  const newMenu = (x, y, parent) => ui.showMenu(x, y, [
    { label: '📁 Nova pasta', run: () => createNode('folder', parent) },
    { label: '📄 Nova página', run: () => createNode('page', parent) },
    { label: '✅ Novo quadro de tarefas', run: () => createNode('board', parent) }
  ])
  const pickIcon = (x, y, id) => ui.showMenu(x, y, [], <IconPickerContent onPick={ic => { ui.closeMenu(); ws.setNode(id, 'icon', ic) }} />)
  const nodeMenu = (x, y, n) => {
    const items = []
    if (n.type !== 'board') items.push(
      { label: '📁 Nova pasta aqui', run: () => createNode('folder', n.id) },
      { label: '📄 Nova página aqui', run: () => createNode('page', n.id) },
      { label: '✅ Novo quadro aqui', run: () => createNode('board', n.id) }, '-')
    items.push(
      { label: '✏️ Renomear', run: () => { select(n.id); setFocusId(n.id) } },
      { label: '😀 Trocar ícone', run: () => pickIcon(x, y, n.id) }, '-',
      { label: '🗑️ Excluir', danger: true, run: () => deleteNode(n) })
    ui.showMenu(x, y, items)
  }
  const ctx = { ws, current, select, expanded, setExp, createNode, newMenu, nodeMenu, pickIcon, focusId, clearFocus: () => setFocusId(null) }

  return (
    <div className="ws">
      <Sidebar {...ctx} onLeave={onLeave} onSettings={() => setView('settings')} settingsOpen={view === 'settings'} />
      <div className="mainwrap">
        <Topbar ws={ws} node={view === 'node' ? node : null} select={select} onFile={() => ui.openModal(close => <FileModal ws={ws} close={close} />)} onInvite={() => ui.openModal(close => <InviteModal ws={ws} close={close} />)} />
        <div className="main">
          {view === 'settings'
            ? <Settings ws={ws} onBack={() => setView('node')} />
            : <NodeView key={node ? node.id : 'none'} {...ctx} node={node} />}
        </div>
      </div>
    </div>
  )
}

function Sidebar ({ ws, onLeave, onSettings, settingsOpen, createNode, newMenu, ...tree }) {
  const { config } = useConfig()
  const profile = A.settings.profile
  const online = ws.online
  const onlineIds = new Set(online.map(u => u.id))
  const known = []
  ws.members.forEach((v, k) => { if (k !== profile.id) known.push({ id: k, name: v.name, color: v.color }) })
  known.sort((x, y) => (onlineIds.has(y.id) - onlineIds.has(x.id)) || x.name.localeCompare(y.name))
  const Person = ({ u, label, on }) => (
    <div className={'person' + (on ? '' : ' off')}>
      <Avatar user={u} /><span className="pn">{u.name}</span>{label && <span className="pl">{label}</span>}<i className={'pdot' + (on ? ' on' : '')} />
    </div>
  )
  return (
    <div className="side">
      <div className="side-head"><span>📚</span><span className="nm">{ws.name}</span></div>
      {config.showPeopleSection && <>
        <div className="sec-label">PESSOAS</div>
        <div className="people">
          <Person u={profile} label="você" on />
          {known.map(u => { const o = online.find(x => x.id === u.id); const pg = o && o.page && ws.nodeData(o.page); return <Person key={u.id} u={u} on={!!o} label={pg ? '· ' + pg.title : ''} /> })}
          {!known.length && <div className="dim small" style={{ padding: '2px 6px' }}>Só você por enquanto. Use 🔗 Convidar.</div>}
        </div>
      </>}
      <div className="sec-label">PÁGINAS</div>
      <Tree ws={ws} online={online} createNode={createNode} newMenu={newMenu} {...tree} />
      <div className="side-foot">
        <button className="btn" onClick={() => createNode('folder', null)}>+ Pasta</button>
        <button className="btn" onClick={() => createNode('page', null)}>+ Página</button>
        <button className="btn" onClick={() => createNode('board', null)}>+ Tarefas</button>
        <button className={'btn' + (settingsOpen ? ' primary' : '')} style={{ flexBasis: '48%' }} onClick={onSettings}>⚙️ Config</button>
        <button className="btn" style={{ flexBasis: '48%' }} onClick={onLeave}>← Projetos</button>
      </div>
    </div>
  )
}

function Topbar ({ ws, node, select, onFile, onInvite }) {
  const online = ws.online
  const n = ws.peerCount
  const crumbs = []
  let c = node; let g = 0
  while (c && g++ < 50) { crumbs.unshift(c); c = c.parent ? ws.nodeData(c.parent) : null }
  return (
    <div className="topbar">
      <div className="crumbs">
        {crumbs.map((x, i) => (
          <React.Fragment key={x.id}>
            <span style={i === crumbs.length - 1 ? { color: 'var(--text)' } : { cursor: 'pointer' }} onClick={() => i < crumbs.length - 1 && select(x.id)}>{x.icon} {x.title || 'Sem título'}</span>
            {i < crumbs.length - 1 && ' / '}
          </React.Fragment>
        ))}
      </div>
      <div className="presence">{online.map(u => <Avatar key={u.id} user={u} />)}</div>
      <div className="status" title={n ? 'Conectado direto (P2P)' : 'Ninguém conectado agora. Suas alterações ficam salvas e sincronizam quando alguém entrar.'}>
        <i className={n ? 'on' : ''} /><span>{n ? `${online.length || n} online` : (ws.netReady ? 'aguardando amigos…' : 'conectando…')}</span>
      </div>
      <button className="btn" onClick={onFile}>💾 Arquivo</button>
      <button className="btn primary" onClick={onInvite}>🔗 Convidar</button>
    </div>
  )
}

function InviteModal ({ ws, close }) {
  const ui = useUI()
  const code = 'nbb-' + ws.project.key
  return <>
    <h2>Convidar amigos</h2>
    <div className="dim">Mande este código para eles. Em "Entrar no projeto de um amigo", é só colar. Todos precisam estar com o app aberto para sincronizar; quem estiver offline recebe as mudanças quando voltar.</div>
    <div className="code">{code}</div>
    <div className="row">
      <button className="btn primary" onClick={() => { clipboard.writeText(code); ui.toast('Código copiado!') }}>Copiar código</button>
      <button className="btn" onClick={close}>Fechar</button>
    </div>
    <p className="dim small">Quem tem o código acessa o projeto — compartilhe só com seus amigos.</p>
  </>
}

function FileModal ({ ws, close }) {
  const ui = useUI()
  const [file, setFile] = useState(ws.file)
  const exportCopy = async () => {
    const f = await saveDialog({ title: 'Exportar cópia', defaultPath: `${ws.name}-backup.nbb`, filters: NBB_FILTER })
    if (f) { try { ws.exportTo(f); ui.toast('Cópia exportada') } catch (e) { ui.toast('Erro: ' + e.message) } }
  }
  const merge = async () => {
    const f = await openDialog({ title: 'Mesclar arquivo .nbb', filters: NBB_FILTER, properties: ['openFile'] })
    if (f) { try { ws.importBuffer(fs.readFileSync(f)); ui.toast('Arquivo mesclado ao projeto') } catch (e) { ui.toast(e.message) } }
  }
  const move = async () => {
    const f = await saveDialog({ title: 'Novo local do arquivo do projeto', defaultPath: ws.file, filters: NBB_FILTER })
    if (f) { try { ws.moveFileTo(f); saveSettings(); setFile(ws.file); ui.toast('Arquivo movido (o antigo continua onde estava)') } catch (e) { ui.toast('Erro: ' + e.message) } }
  }
  return <>
    <h2>Arquivo do projeto</h2>
    <div className="dim">Todo o conteúdo (páginas, pastas, tarefas) fica em UM arquivo .nbb, salvo automaticamente. Copie-o para fazer backup. Se ele estiver numa pasta sincronizada (Dropbox, Google Drive, Syncthing, git…), as mudanças que chegarem pelo arquivo são mescladas automaticamente, sem conflito.</div>
    <div className="code">{file}</div>
    <div className="row" style={{ flexWrap: 'wrap' }}>
      <button className="btn" onClick={() => reveal(ws.file)}>📂 Mostrar na pasta</button>
      <button className="btn" onClick={exportCopy}>📤 Exportar cópia…</button>
      <button className="btn" onClick={merge}>📥 Mesclar arquivo…</button>
      <button className="btn" onClick={move}>📁 Mudar local do arquivo…</button>
    </div>
    <p className="dim small">Atenção: o arquivo contém a chave de acesso do projeto — não o publique.</p>
    <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn primary" onClick={close}>Fechar</button></div>
  </>
}
