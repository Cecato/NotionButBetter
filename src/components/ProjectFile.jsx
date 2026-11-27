// "Project file" card (Settings tab): live path, backup, merge and move.
import React from 'react'
import fs from 'fs'
import { saveSettings, reveal, openDialog, saveDialog, NBB_FILTER } from '../lib/appdata'
import { useT, useUI, useWsEvent } from '../hooks'

const fmtSize = n => (n < 1024 ? n + ' B' : (n / 1024).toFixed(1) + ' KB')

export default function ProjectFile ({ ws }) {
  const t = useT()
  const ui = useUI()
  useWsEvent(ws, ['saved', 'fileMoved', 'fileMerged'])
  const exportCopy = async () => {
    const f = await saveDialog({ title: t('pf.dlgExport'), defaultPath: `${ws.name}-backup.nbb`, filters: NBB_FILTER })
    if (f) { try { ws.exportTo(f); ui.toast(t('pf.exported')) } catch (e) { ui.toast(t('pf.error', { error: e.message })) } }
  }
  const merge = async () => {
    const f = await openDialog({ title: t('pf.dlgMerge'), filters: NBB_FILTER, properties: ['openFile'] })
    if (f) { try { ws.importBuffer(fs.readFileSync(f)); ui.toast(t('pf.mergedToast')) } catch (e) { ui.toast(e.message) } }
  }
  const move = async () => {
    const f = await saveDialog({ title: t('pf.dlgMove'), defaultPath: ws.file, filters: NBB_FILTER })
    if (f) { try { ws.moveFileTo(f); saveSettings(); ui.toast(t('pf.moved')) } catch (e) { ui.toast(t('pf.error', { error: e.message })) } }
  }
  const ls = ws.lastSaved
  return (
    <div className="card">
      <h3>{t('pf.title')}</h3>
      <div className="dim small" style={{ marginBottom: 8 }}>{t('pf.desc')}</div>
      <div className="code" style={{ fontSize: 12 }}>{ws.file}</div>
      <div className="dim small" style={{ marginBottom: 10 }}>
        {ls ? t('pf.saved', { time: new Date(ls.at).toLocaleTimeString(), size: fmtSize(ls.size) }) : t('pf.notSaved')}
        {ws.saveError && <span style={{ color: 'var(--danger)' }}> · ⚠️ {ws.saveError}</span>}
      </div>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <button className="btn" onClick={() => reveal(ws.file)}>{t('pf.reveal')}</button>
        <button className="btn" onClick={exportCopy}>{t('pf.export')}</button>
        <button className="btn" onClick={merge}>{t('pf.merge')}</button>
        <button className="btn" onClick={move}>{t('pf.move')}</button>
      </div>
      <div className="dim small" style={{ marginTop: 10 }}>{t('pf.warn')}</div>
    </div>
  )
}
