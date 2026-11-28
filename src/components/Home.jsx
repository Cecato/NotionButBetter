import React, { useState } from 'react'
import { A, rememberProject, saveProfile } from '../lib/appdata'
import BackupDialog from './BackupDialog'
import { useConfig, useForce, useT, useUI } from '../hooks'
import Settings from './Settings'

export const TEMPLATES = ['default', 'gamedev', 'blank'] // labels: tpl.<id>

export default function Home ({ onOpen }) {
  const t = useT()
  const ui = useUI()
  const { config } = useConfig()
  const force = useForce()
  const [showSettings, setShowSettings] = useState(false)
  const [pname, setPname] = useState('')
  const [tpl, setTpl] = useState(config.defaultTemplate)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const profile = A.settings.profile

  if (showSettings) return <Settings onBack={() => setShowSettings(false)} />

  const needName = () => { if (!profile.name.trim()) { ui.toast(t('home.needName')); return true } return false }

  const run = async action => {
    if (needName() || busy) return
    setBusy(true)
    try { await action() } catch (error) { ui.toast(error.message) } finally { setBusy(false) }
  }
  const open = async (p, creator = false) => {
    if (!p) return
    rememberProject(p); force()
    await onOpen(p, creator, tpl)
  }
  const create = () => run(async () => {
    if (!pname.trim()) { ui.toast(t('home.needProjectName')); return }
    await open(await window.nbb.create(pname.trim()), true)
  })
  const join = () => run(async () => open(await window.nbb.join(code.trim())))
  const migrate = () => run(async () => open(await window.nbb.migrate()))
  const restore = () => {
    if (needName()) return
    ui.openModal(close => <BackupDialog close={close} operation={async password => open(await window.nbb.restore(null, password))} />)
  }
  const remove = (e, p) => {
    e.stopPropagation()
    if (confirm(t('home.removeConfirm', { name: p.name, file: p.file }))) {
      window.nbb.hide(p.id).then(() => { A.settings.projects = A.settings.projects.filter(x => x !== p); force() }).catch(error => ui.toast(error.message))
    }
  }

  return (
    <div className="home">
      <div className="hdr">
        <h1>📝 NotionButBetter</h1>
        <button className="btn" onClick={() => setShowSettings(true)}>{t('home.settings')}</button>
      </div>
      <div className="sub">{t('app.tagline')}</div>

      <div className="card">
        <h3>{t('home.profile')}</h3>
        <input className="field" style={{ maxWidth: 320 }} maxLength={160} placeholder={t('home.namePlaceholder')} value={profile.name}
          onChange={e => { profile.name = e.target.value; saveProfile().catch(error => ui.toast(error.message)); force() }} />
      </div>

      <div className="card">
        <h3>{t('home.createTitle')}</h3>
        <div className="row">
          <input className="field" maxLength={160} placeholder={t('home.projectName')} value={pname} onChange={e => setPname(e.target.value)} onKeyDown={e => e.key === 'Enter' && create()} />
          <select style={{ minWidth: 170 }} value={tpl} onChange={e => setTpl(e.target.value)}>
            {TEMPLATES.map(id => <option key={id} value={id}>{t('tpl.' + id)}</option>)}
          </select>
          <button className="btn primary" disabled={busy} onClick={create}>{t('home.create')}</button>
        </div>
        <div className="dim small" style={{ marginTop: 8 }}>{t('home.templateHint')}</div>
      </div>

      <div className="card">
        <h3>{t('home.joinTitle')}</h3>
        <div className="row">
          <input className="field" maxLength={1024} placeholder="nbb2-?" value={code} onChange={e => setCode(e.target.value)} onKeyDown={e => e.key === 'Enter' && join()} />
          <button className="btn primary" disabled={busy} onClick={join}>{t('home.join')}</button>
        </div>
      </div>

      <div className="card">
        <h3>{t('home.openTitle')}</h3>
        <div className="dim small" style={{ marginBottom: 10 }}>{t('secure.importHint')}</div>
        <button className="btn" onClick={migrate} disabled={busy}>{t('secure.migrate')}</button> <button className="btn" onClick={restore} disabled={busy}>{t('secure.restore')}</button>
        {A.legacy.map((p, index) => <div className="dim small" key={index}>{p.name} ? {p.file}</div>)}
      </div>

      <div className="card">
        <h3>{t('home.yourProjects')}</h3>
        {!A.settings.projects.length && <div className="dim">{t('home.noProjects')}</div>}
        {A.settings.projects.map(p => (
          <div key={p.id} className="proj" onClick={() => run(() => onOpen(p, false))}>
            <span className="ic">📁</span>
            <span className="nm"><div>{p.name}</div><div className="dim small" style={{ fontWeight: 400 }}>{p.file}</div></span>
            <button className="btn small" title={t('home.revealTip')} onClick={e => { e.stopPropagation(); window.nbb.revealProject(p.id).catch(error => ui.toast(error.message)) }}>📂</button>
            <button className="btn small" onClick={e => { e.stopPropagation(); run(async () => open(await window.nbb.recover(p.id))) }}>{t('secure.recover')}</button>
            <button className="btn danger small" onClick={e => remove(e, p)}>{t('home.remove')}</button>
          </div>
        ))}
      </div>
    </div>
  )
}
