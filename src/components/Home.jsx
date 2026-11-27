import React, { useState } from 'react'
import fs from 'fs'
import crypto from 'crypto'
import { A, ensureFile, saveSettings, reveal, openDialog, NBB_FILTER } from '../lib/appdata'
import { decodeNbb, uid } from '../lib/workspace'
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
  const profile = A.settings.profile

  if (showSettings) return <Settings onBack={() => setShowSettings(false)} />

  const needName = () => { if (!profile.name.trim()) { ui.toast(t('home.needName')); return true } return false }

  const create = () => {
    if (needName()) return
    const n = pname.trim(); if (!n) { ui.toast(t('home.needProjectName')); return }
    const p = { id: uid(), key: crypto.randomBytes(32).toString('hex'), name: n }
    ensureFile(p); A.settings.projects.push(p); saveSettings(); onOpen(p, true, tpl)
  }
  const join = () => {
    if (needName()) return
    const key = code.trim().replace(/^nbb-/, '')
    if (!/^[0-9a-f]{64}$/i.test(key)) { ui.toast(t('home.badCode')); return }
    let p = A.settings.projects.find(x => x.key === key.toLowerCase())
    // `unnamed`: the real name arrives through sync, then the file is renamed (see Shell)
    if (!p) { p = { id: uid(), key: key.toLowerCase(), name: t('project.shared'), unnamed: true }; ensureFile(p); A.settings.projects.push(p); saveSettings() }
    onOpen(p, false)
  }
  const openFile = async () => {
    if (needName()) return
    const f = await openDialog({ title: t('home.openDialog'), filters: NBB_FILTER, properties: ['openFile'] })
    if (!f) return
    try {
      const buf = fs.readFileSync(f); const { header } = decodeNbb(buf)
      if (!/^[0-9a-f]{64}$/i.test(header.key || '')) throw new Error(t('home.noKey'))
      let p = A.settings.projects.find(x => x.key === header.key)
      if (p) {
        const w = await onOpen(p, false)
        if (w) { try { w.importBuffer(buf); ui.toast(t('home.merged')) } catch (e) { ui.toast(e.message) } }
        return
      }
      p = { id: uid(), key: header.key, name: header.name || 'Project', file: f }
      A.settings.projects.push(p); saveSettings(); onOpen(p, false)
    } catch (e) { ui.toast(t('home.openFail', { error: e.message })) }
  }
  const remove = (e, p) => {
    e.stopPropagation()
    if (confirm(t('home.removeConfirm', { name: p.name, file: p.file }))) {
      A.settings.projects = A.settings.projects.filter(x => x !== p); saveSettings(); force()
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
        <input className="field" style={{ maxWidth: 320 }} placeholder={t('home.namePlaceholder')} value={profile.name}
          onChange={e => { profile.name = e.target.value; saveSettings(); force() }} />
      </div>

      <div className="card">
        <h3>{t('home.createTitle')}</h3>
        <div className="row">
          <input className="field" placeholder={t('home.projectName')} value={pname} onChange={e => setPname(e.target.value)} onKeyDown={e => e.key === 'Enter' && create()} />
          <select style={{ minWidth: 170 }} value={tpl} onChange={e => setTpl(e.target.value)}>
            {TEMPLATES.map(id => <option key={id} value={id}>{t('tpl.' + id)}</option>)}
          </select>
          <button className="btn primary" onClick={create}>{t('home.create')}</button>
        </div>
        <div className="dim small" style={{ marginTop: 8 }}>{t('home.templateHint')}</div>
      </div>

      <div className="card">
        <h3>{t('home.joinTitle')}</h3>
        <div className="row">
          <input className="field" placeholder={t('home.codePlaceholder')} value={code} onChange={e => setCode(e.target.value)} onKeyDown={e => e.key === 'Enter' && join()} />
          <button className="btn primary" onClick={join}>{t('home.join')}</button>
        </div>
      </div>

      <div className="card">
        <h3>{t('home.openTitle')}</h3>
        <div className="dim small" style={{ marginBottom: 10 }}>{t('home.openHint')}</div>
        <button className="btn" onClick={openFile}>{t('home.openBtn')}</button>
      </div>

      <div className="card">
        <h3>{t('home.yourProjects')}</h3>
        {!A.settings.projects.length && <div className="dim">{t('home.noProjects')}</div>}
        {A.settings.projects.map(p => (
          <div key={p.id} className="proj" onClick={() => !needName() && onOpen(p, false)}>
            <span className="ic">📁</span>
            <span className="nm"><div>{p.name}</div><div className="dim small" style={{ fontWeight: 400 }}>{p.file}</div></span>
            <button className="btn small" title={t('home.revealTip')} onClick={e => { e.stopPropagation(); reveal(p.file) }}>📂</button>
            <button className="btn danger small" onClick={e => remove(e, p)}>{t('home.remove')}</button>
          </div>
        ))}
      </div>
    </div>
  )
}
