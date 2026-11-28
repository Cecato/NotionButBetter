import { Download, FolderInput, FolderOpen, Upload } from 'lucide-react'
import NodeIcon from './NodeIcon'
import React from 'react'
import { useT, useUI, useWsEvent } from '../hooks'
import BackupDialog from './BackupDialog'

export default function ProjectFile ({ ws }) {
  const t = useT()
  const ui = useUI()
  useWsEvent(ws, ['status', 'change'])
  const id = ws.project.id
  const openBackup = action => ui.openModal(close => <BackupDialog close={close} operation={async password => {
    await ws.saveNow()
    const result = await action(id, password)
    if (result) ui.toast(t('secure.backupDone'))
  }} />)
  const nodes = ws.allNodes().filter(node => node.trashed)
  const tasks = [...ws.tasks].filter(([, task]) => task.get('trashed'))
  return <>
    <div className="card">
      <h3>{t('pf.title')}</h3>
      <div className="code" style={{ fontSize: 12 }}>{ws.file}</div>
      <p className="dim small">
        {ws.lastSaved ? t('pf.saved', { time: new Date(ws.lastSaved.at).toLocaleTimeString(), size: (ws.lastSaved.size / 1024).toFixed(1) + ' KB' }) : t('pf.notSaved')}
        {ws.saveError && <span role="alert"> · {ws.saveError}</span>}
      </p>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <button className="btn" onClick={() => window.nbb.revealProject(id).catch(error => ui.toast(error.message))}><FolderOpen size={16} />{t('pf.reveal')}</button>
        <button className="btn" onClick={() => openBackup(window.nbb.backup)}><Download size={16} />{t('secure.export')}</button>
        <button className="btn" onClick={() => openBackup(window.nbb.restore)}><Upload size={16} />{t('secure.merge')}</button>
        <button className="btn" onClick={async () => {
          try {
            await ws.saveNow()
            const target = await window.nbb.relocate(id)
            if (target) { ws.file = target.file; Object.assign(ws.project, target); ws.emit('status'); ui.toast(t('pf.moved')) }
          } catch (e) { ui.toast(e.message) }
        }}><FolderInput size={16} />{t('pf.move')}</button>
      </div>
    </div>
    <div className="card">
      <h3>{t('secure.trash')}</h3>
      {!nodes.length && !tasks.length && <span className="dim">{t('secure.trashEmpty')}</span>}
      {nodes.map(node => <div className="srow" key={node.id}>
        <span><NodeIcon node={node} /> {node.title}</span>
        <button className="btn small" onClick={() => ws.setNode(node.id, 'trashed', false)}>{t('secure.restoreItem')}</button>
      </div>)}
      {tasks.map(([id, task]) => <div className="srow" key={id}>
        <span>{task.get('title')}</span>
        <button className="btn small" onClick={() => ws.setTask(id, 'trashed', false)}>{t('secure.restoreItem')}</button>
      </div>)}
    </div>
  </>
}
