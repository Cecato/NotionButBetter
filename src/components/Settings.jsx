// Settings tab. The controls are GENERATED from CONFIG_FIELDS (src/lib/config.js).
import React, { useEffect, useState } from 'react'
import { A, COLORS, saveProfile } from '../lib/appdata'
import { CONFIG_FIELDS, COLOR_TOKENS, DEFAULT_CONFIG, aiPrompt, configFile } from '../lib/config'
import { useConfig, useForce, useT, useUI } from '../hooks'
import ProjectFile from './ProjectFile'

const SECTION_ICONS = { 'sec.language': '🌐', 'sec.appearance': '🎨', 'sec.layout': '📐', 'sec.editor': '✏️', 'sec.behavior': '🧭' }
const ACCENTS = ['#366d91', '#4a9eff', '#7c6cff', '#e5584f', '#f2994a', '#4caf7d', '#e255a1', '#14b8a6', '#8b8b8b']

function Row ({ label, children }) {
  return <div className="srow"><div className="lbl">{label}</div><div className="ctl">{children}</div></div>
}

function Field ({ f, value, onChange }) {
  const t = useT()
  switch (f.type) {
    case 'select': return <select value={value} onChange={e => onChange(e.target.value)}>{f.options.map(o => <option key={o[0]} value={o[0]}>{o[2] ? o[1] : t(o[1])}</option>)}</select>
    case 'bool': return <button className={'switch' + (value ? ' on' : '')} onClick={() => onChange(!value)} role="switch" aria-checked={value} />
    case 'color': return <input type="color" value={value} onChange={e => onChange(e.target.value)} />
    case 'range': return <><input type="range" min={f.min} max={f.max} step={f.step} value={value} onChange={e => onChange(Number(e.target.value))} /><span className="val">{value}{f.unit}</span></>
    default: return <input className="field" placeholder={f.placeholder ? t(f.placeholder) : ''} value={value} onChange={e => onChange(e.target.value)} />
  }
}

export default function Settings ({ ws, onBack }) {
  const t = useT()
  const ui = useUI()
  const { config, update, reset } = useConfig()
  const force = useForce()
  const profile = A.settings.profile
  const sections = [...new Set(CONFIG_FIELDS.map(f => f.section))]
  const [css, setCss] = useState(config.customCss)
  useEffect(() => setCss(config.customCss), [config.customCss])
  const themeNow = document.documentElement.dataset.theme

  const setProfile = patch => { Object.assign(profile, patch); saveProfile().catch(error => ui.toast(error.message)); ws && ws.updateProfile(); force() }

  return (
    <div className="settings">
      {onBack && <button className="back" onClick={onBack}>{t('set.back')}</button>}
      <h1>{t('set.title')}</h1>
      <div className="dim" style={{ marginBottom: 20 }}>{t('set.intro')}</div>

      {ws ? <ProjectFile ws={ws} /> : (
        <div className="card">
          <h3>{t('set.projectsFolder')}</h3>
          <div className="dim small" style={{ marginBottom: 8 }}>{t('set.projectsFolderHint')}</div>
          <div className="code">{A.projectsDir}</div>
          <button className="btn" onClick={() => window.nbb.revealProjects().catch(error => ui.toast(error.message))}>{t('set.openFolder')}</button>
        </div>
      )}

      <div className="card">
        <h3>{t('set.profile')}</h3>
        <Row label={t('set.yourName')}><input className="field" maxLength={160} value={profile.name} onChange={e => setProfile({ name: e.target.value })} /></Row>
        <Row label={t('set.yourColor')}>
          <div className="swatches">{COLORS.map(c => <button key={c} className={c === profile.color ? 'on' : ''} style={{ background: c }} onClick={() => setProfile({ color: c })} />)}</div>
        </Row>
      </div>

      {sections.map(sec => (
        <div className="card" key={sec}>
          <h3>{SECTION_ICONS[sec] || '•'} {t(sec)}</h3>
          {CONFIG_FIELDS.filter(f => f.section === sec).map(f => (
            <Row key={f.key} label={t(f.label)}>
              {f.key === 'accentColor' && <div className="swatches">{ACCENTS.map(c => <button key={c} className={c.toLowerCase() === config.accentColor.toLowerCase() ? 'on' : ''} style={{ background: c }} onClick={() => update({ accentColor: c })} />)}</div>}
              <Field f={f} value={config[f.key]} onChange={v => update({ [f.key]: v })} />
            </Row>
          ))}
        </div>
      ))}

      <div className="card">
        <h3>{t('set.colors', { theme: t(themeNow === 'dark' ? 'set.themeDark' : 'set.themeLight') })}</h3>
        <div className="dim small" style={{ marginBottom: 8 }}>{t('set.colorsHint')}</div>
        {COLOR_TOKENS.map(tok => {
          const over = (config.colors[themeNow] || {})[tok]
          const cur = over || getComputedStyle(document.documentElement).getPropertyValue('--' + tok).trim()
          const setTok = v => update({ colors: { ...config.colors, [themeNow]: { ...config.colors[themeNow], [tok]: v } } })
          return (
            <Row key={tok} label={<code>{tok}</code>}>
              <input type="color" value={/^#[0-9a-f]{6}$/i.test(cur) ? cur : '#000000'} onChange={e => setTok(e.target.value)} />
              {over && <button className="btn small" onClick={() => { const c = { ...config.colors[themeNow] }; delete c[tok]; update({ colors: { ...config.colors, [themeNow]: c } }) }}>{t('set.default')}</button>}
            </Row>
          )
        })}
      </div>

      <div className="card">
        <h3>{t('set.advanced')}</h3>
        <div className="dim small" style={{ marginBottom: 10 }}>{t('set.advHint')}</div>
        <div className="code" style={{ fontSize: 12 }}>{configFile()}</div>
        <div className="row" style={{ flexWrap: 'wrap', marginBottom: 14 }}>
          <button className="btn" onClick={() => window.nbb.revealConfig().catch(error => ui.toast(error.message))}>{t('set.showConfig')}</button>
          <button className="btn primary" onClick={() => { window.nbb.copy(aiPrompt()).then(() => ui.toast(t('set.aiCopied'))).catch(error => ui.toast(error.message)) }}>{t('set.aiPrompt')}</button>
          <button className="btn danger" onClick={() => { if (confirm(t('set.resetConfirm'))) reset() }}>{t('set.reset')}</button>
        </div>
        <div className="lbl" style={{ fontWeight: 500, marginBottom: 6 }}>{t('set.customCss')}</div>
        <textarea className="cssbox" spellCheck={false} value={css} placeholder={'.trow { font-size: 15px }\n.btn { border-radius: 10px }'}
          onChange={e => setCss(e.target.value)} onBlur={() => css !== config.customCss && update({ customCss: css })} />
        <div className="dim small">{t('set.cssHint')}</div>
      </div>
      <div className="dim small">{t('set.factory', { n: Object.keys(DEFAULT_CONFIG).length })}</div>
    </div>
  )
}
