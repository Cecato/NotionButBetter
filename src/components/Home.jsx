import React, { useState } from 'react'
import fs from 'fs'
import crypto from 'crypto'
import { A, ensureFile, saveSettings, reveal, openDialog, NBB_FILTER } from '../lib/appdata'
import { decodeNbb, uid } from '../lib/workspace'
import { useConfig, useForce, useUI } from '../hooks'
import Settings from './Settings'

export const TEMPLATES = [['default', '📚 Padrão'], ['gamedev', '🎮 Game dev'], ['blank', '📄 Em branco']]

export default function Home ({ onOpen }) {
  const ui = useUI()
  const { config } = useConfig()
  const force = useForce()
  const [showSettings, setShowSettings] = useState(false)
  const [pname, setPname] = useState('')
  const [tpl, setTpl] = useState(config.defaultTemplate)
  const [code, setCode] = useState('')
  const profile = A.settings.profile

  if (showSettings) return <Settings onBack={() => setShowSettings(false)} />

  const needName = () => { if (!profile.name.trim()) { ui.toast('Digite seu nome primeiro'); return true } return false }

  const create = () => {
    if (needName()) return
    const n = pname.trim(); if (!n) { ui.toast('Dê um nome ao projeto'); return }
    const p = { id: uid(), key: crypto.randomBytes(32).toString('hex'), name: n }
    ensureFile(p); A.settings.projects.push(p); saveSettings(); onOpen(p, true, tpl)
  }
  const join = () => {
    if (needName()) return
    const key = code.trim().replace(/^nbb-/, '')
    if (!/^[0-9a-f]{64}$/i.test(key)) { ui.toast('Código inválido'); return }
    let p = A.settings.projects.find(x => x.key === key.toLowerCase())
    if (!p) { p = { id: uid(), key: key.toLowerCase(), name: 'Projeto compartilhado' }; ensureFile(p); A.settings.projects.push(p); saveSettings() }
    onOpen(p, false)
  }
  const openFile = async () => {
    if (needName()) return
    const f = await openDialog({ title: 'Abrir projeto', filters: NBB_FILTER, properties: ['openFile'] })
    if (!f) return
    try {
      const buf = fs.readFileSync(f); const { header } = decodeNbb(buf)
      if (!/^[0-9a-f]{64}$/i.test(header.key || '')) throw new Error('arquivo sem chave de projeto')
      let p = A.settings.projects.find(x => x.key === header.key)
      if (p) {
        const w = await onOpen(p, false)
        if (w) { try { w.importBuffer(buf); ui.toast('Conteúdo do arquivo mesclado ao projeto') } catch (e) { ui.toast(e.message) } }
        return
      }
      p = { id: uid(), key: header.key, name: header.name || 'Projeto', file: f }
      A.settings.projects.push(p); saveSettings(); onOpen(p, false)
    } catch (e) { ui.toast('Não foi possível abrir: ' + e.message) }
  }
  const remove = (e, p) => {
    e.stopPropagation()
    if (confirm(`Remover "${p.name}" da lista?\n\nO arquivo .nbb continua no disco (${p.file}) e você pode reabri-lo depois.`)) {
      A.settings.projects = A.settings.projects.filter(x => x !== p); saveSettings(); force()
    }
  }

  return (
    <div className="home">
      <div className="hdr">
        <h1>📝 NotionButBetter</h1>
        <button className="btn" onClick={() => setShowSettings(true)}>⚙️ Configurações</button>
      </div>
      <div className="sub">Workspace colaborativo para o seu time. Sem servidor: os computadores se conectam direto (P2P).</div>

      <div className="card">
        <h3>Seu perfil</h3>
        <input className="field" style={{ maxWidth: 320 }} placeholder="Seu nome (aparece para os amigos)" value={profile.name}
          onChange={e => { profile.name = e.target.value; saveSettings(); force() }} />
      </div>

      <div className="card">
        <h3>Criar novo projeto</h3>
        <div className="row">
          <input className="field" placeholder="Nome do projeto" value={pname} onChange={e => setPname(e.target.value)} onKeyDown={e => e.key === 'Enter' && create()} />
          <select style={{ minWidth: 170 }} value={tpl} onChange={e => setTpl(e.target.value)}>
            {TEMPLATES.map(t => <option key={t[0]} value={t[0]}>{t[1]}</option>)}
          </select>
          <button className="btn primary" onClick={create}>Criar</button>
        </div>
        <div className="dim small" style={{ marginTop: 8 }}>Modelo: define as pastas e páginas iniciais do projeto.</div>
      </div>

      <div className="card">
        <h3>Entrar no projeto de um amigo</h3>
        <div className="row">
          <input className="field" placeholder="Cole o código de convite (nbb-…)" value={code} onChange={e => setCode(e.target.value)} onKeyDown={e => e.key === 'Enter' && join()} />
          <button className="btn primary" onClick={join}>Entrar</button>
        </div>
      </div>

      <div className="card">
        <h3>Abrir arquivo de projeto (.nbb)</h3>
        <div className="dim small" style={{ marginBottom: 10 }}>Abre um backup ou um arquivo que um amigo mandou (ou que está numa pasta sincronizada: Dropbox, Drive, Syncthing…).</div>
        <button className="btn" onClick={openFile}>📥 Escolher arquivo…</button>
      </div>

      <div className="card">
        <h3>Seus projetos</h3>
        {!A.settings.projects.length && <div className="dim">Nenhum projeto ainda.</div>}
        {A.settings.projects.map(p => (
          <div key={p.id} className="proj" onClick={() => !needName() && onOpen(p, false)}>
            <span className="ic">📁</span>
            <span className="nm"><div>{p.name}</div><div className="dim small" style={{ fontWeight: 400 }}>{p.file}</div></span>
            <button className="btn small" title="Mostrar arquivo na pasta" onClick={e => { e.stopPropagation(); reveal(p.file) }}>📂</button>
            <button className="btn danger small" onClick={e => remove(e, p)}>Remover</button>
          </div>
        ))}
      </div>
    </div>
  )
}
