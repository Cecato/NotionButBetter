// Aba de Configurações. Os controles são GERADOS a partir de CONFIG_FIELDS (src/lib/config.js).
import React, { useEffect, useState } from 'react'
import { clipboard } from 'electron'
import { A, COLORS, saveSettings, reveal } from '../lib/appdata'
import { CONFIG_FIELDS, COLOR_TOKENS, DEFAULT_CONFIG, aiPrompt, configFile } from '../lib/config'
import { useConfig, useForce, useUI } from '../hooks'
import ProjectFile from './ProjectFile'

function Row ({ label, children }) {
  return <div className="srow"><div className="lbl">{label}</div><div className="ctl">{children}</div></div>
}

function Field ({ f, value, onChange }) {
  switch (f.type) {
    case 'select': return <select value={value} onChange={e => onChange(e.target.value)}>{f.options.map(o => <option key={o[0]} value={o[0]}>{o[1]}</option>)}</select>
    case 'bool': return <button className={'switch' + (value ? ' on' : '')} onClick={() => onChange(!value)} role="switch" aria-checked={value} />
    case 'color': return <input type="color" value={value} onChange={e => onChange(e.target.value)} />
    case 'range': return <><input type="range" min={f.min} max={f.max} step={f.step} value={value} onChange={e => onChange(Number(e.target.value))} /><span className="val">{value}{f.unit}</span></>
    default: return <input className="field" placeholder={f.placeholder} value={value} onChange={e => onChange(e.target.value)} />
  }
}

const ACCENTS = ['#4a9eff', '#7c6cff', '#e5584f', '#f2994a', '#4caf7d', '#e255a1', '#14b8a6', '#8b8b8b']

export default function Settings ({ ws, onBack }) {
  const ui = useUI()
  const { config, update, reset } = useConfig()
  const force = useForce()
  const profile = A.settings.profile
  const sections = [...new Set(CONFIG_FIELDS.map(f => f.section))]
  const [css, setCss] = useState(config.customCss)
  useEffect(() => setCss(config.customCss), [config.customCss])
  const themeNow = document.documentElement.dataset.theme

  const setProfile = patch => { Object.assign(profile, patch); saveSettings(); ws && ws.updateProfile(); force() }

  return (
    <div className="settings">
      {onBack && <button className="back" onClick={onBack}>← Voltar</button>}
      <h1>⚙️ Configurações</h1>
      <div className="dim" style={{ marginBottom: 20 }}>Tudo aqui é salvo em <code>config.json</code> e vale na hora. Dá para editar o arquivo à mão (ou pedir para uma IA) — veja “Avançado”.</div>

      {ws ? <ProjectFile ws={ws} /> : (
        <div className="card">
          <h3>💾 Pasta dos projetos</h3>
          <div className="dim small" style={{ marginBottom: 8 }}>Novos projetos são salvos aqui, ao lado do programa (nada para configurar). Dá para mover cada projeto depois, dentro do projeto.</div>
          <div className="code">{A.docsDir}</div>
          <button className="btn" onClick={() => reveal(A.docsDir)}>📂 Abrir pasta</button>
        </div>
      )}

      <div className="card">
        <h3>👤 Perfil</h3>
        <Row label="Seu nome"><input className="field" value={profile.name} onChange={e => setProfile({ name: e.target.value })} /></Row>
        <Row label="Sua cor">
          <div className="swatches">{COLORS.map(c => <button key={c} className={c === profile.color ? 'on' : ''} style={{ background: c }} onClick={() => setProfile({ color: c })} />)}</div>
        </Row>
      </div>

      {sections.map(sec => (
        <div className="card" key={sec}>
          <h3>{{ Aparência: '🎨', Layout: '📐', Editor: '✏️', Comportamento: '🧭' }[sec] || '•'} {sec}</h3>
          {CONFIG_FIELDS.filter(f => f.section === sec).map(f => (
            <Row key={f.key} label={f.label}>
              {f.key === 'accentColor' && <div className="swatches">{ACCENTS.map(c => <button key={c} className={c.toLowerCase() === config.accentColor.toLowerCase() ? 'on' : ''} style={{ background: c }} onClick={() => update({ accentColor: c })} />)}</div>}
              <Field f={f} value={config[f.key]} onChange={v => update({ [f.key]: v })} />
            </Row>
          ))}
        </div>
      ))}

      <div className="card">
        <h3>🧪 Cores do tema ({themeNow === 'dark' ? 'escuro' : 'claro'})</h3>
        <div className="dim small" style={{ marginBottom: 8 }}>Sobrescreva cores individuais do tema atual. Vazio = padrão.</div>
        {COLOR_TOKENS.map(t => {
          const over = (config.colors[themeNow] || {})[t]
          const cur = over || getComputedStyle(document.documentElement).getPropertyValue('--' + t).trim()
          const setTok = v => update({ colors: { ...config.colors, [themeNow]: { ...config.colors[themeNow], [t]: v } } })
          return (
            <Row key={t} label={<code>{t}</code>}>
              <input type="color" value={/^#[0-9a-f]{6}$/i.test(cur) ? cur : '#000000'} onChange={e => setTok(e.target.value)} />
              {over && <button className="btn small" onClick={() => { const c = { ...config.colors[themeNow] }; delete c[t]; update({ colors: { ...config.colors, [themeNow]: c } }) }}>Padrão</button>}
            </Row>
          )
        })}
      </div>

      <div className="card">
        <h3>🛠️ Avançado (e IA)</h3>
        <div className="dim small" style={{ marginBottom: 10 }}>
          O arquivo <code>config.json</code> é recarregado ao vivo. Abra-o num editor — ou cole o prompt abaixo numa IA (Claude, etc.) dizendo o que quer mudar.
        </div>
        <div className="code" style={{ fontSize: 12 }}>{configFile()}</div>
        <div className="row" style={{ flexWrap: 'wrap', marginBottom: 14 }}>
          <button className="btn" onClick={() => reveal(configFile())}>📂 Mostrar config.json</button>
          <button className="btn primary" onClick={() => { clipboard.writeText(aiPrompt()); ui.toast('Prompt copiado — cole na sua IA') }}>🤖 Copiar prompt para IA</button>
          <button className="btn danger" onClick={() => { if (confirm('Restaurar todas as configurações para o padrão?')) reset() }}>↺ Restaurar padrões</button>
        </div>
        <div className="lbl" style={{ fontWeight: 500, marginBottom: 6 }}>CSS personalizado</div>
        <textarea className="cssbox" spellCheck={false} value={css} placeholder={'.trow { font-size: 15px }\n.btn { border-radius: 10px }'}
          onChange={e => setCss(e.target.value)} onBlur={() => css !== config.customCss && update({ customCss: css })} />
        <div className="dim small">Aplica ao sair do campo. Classes úteis: .side .trow .tree .page .block .tcard .col .btn .menu .modal</div>
      </div>
      <div className="dim small">Padrões de fábrica: veja <code>DEFAULT_CONFIG</code> em src/lib/config.js ({Object.keys(DEFAULT_CONFIG).length} chaves).</div>
    </div>
  )
}
