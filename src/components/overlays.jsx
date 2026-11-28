import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { t } from '../lib/i18n'

export const EMOJIS = '📁 📂 📄 📝 📜 📚 📌 🎮 🕹️ 👾 🎯 🏆 ⚔️ 🛡️ 🏹 🧙 🐉 👹 💀 🚀 🌍 🗺️ 🏰 🌲 🎨 🖌️ 🖼️ 🎬 🎞️ 🎭 🔊 🎵 🎧 🎹 💻 ⚙️ 🧩 🔧 🛠️ 🐛 🔬 🧪 💡 ⭐ 🔥 ❤️ ✅ ❌ ⚠️ 📅 ⏱️ 💰 📈 📊 🧠 💬 🔒 🔗 📦 🧱 🧮 🎲'.split(' ')

// Floating menu. items: { label, run, danger } | '-'. `extra` = React content above the items.
export function Menu ({ x, y, items, extra, onClose }) {
  const ref = useRef()
  const [pos, setPos] = useState({ left: x, top: y })
  useLayoutEffect(() => {
    const r = ref.current.getBoundingClientRect()
    setPos({ left: Math.max(4, Math.min(x, innerWidth - r.width - 4)), top: Math.max(4, Math.min(y, innerHeight - r.height - 4)) })
  }, [x, y])
  useEffect(() => {
    const down = e => { if (ref.current && !ref.current.contains(e.target)) onClose() }
    const key = e => { if (e.key === 'Escape') onClose() }
    document.addEventListener('mousedown', down, true); document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('mousedown', down, true); document.removeEventListener('keydown', key, true) }
  }, [])
  return (
    <div className="menu" ref={ref} style={pos}>
      {extra}
      {items.map((it, i) => it === '-'
        ? <hr key={i} />
        : <button key={i} className={it.danger ? 'danger' : ''} onClick={() => { onClose(); it.run() }}>{it.label}</button>)}
    </div>
  )
}

export function IconPickerContent ({ onPick }) {
  const [custom, setCustom] = useState('')
  return (
    <div>
      <input className="field" autoFocus placeholder={t('emoji.paste')} style={{ margin: 4, width: 'calc(100% - 8px)' }} value={custom}
        onChange={e => setCustom(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && custom.trim()) onPick(custom.trim().slice(0, 4)) }} />
      <div className="emojis">{EMOJIS.map(e => <button key={e} onClick={() => onPick(e)}>{e}</button>)}</div>
    </div>
  )
}

export function Modal ({ onClose, children }) {
  useEffect(() => {
    const esc = e => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [])
  return (
    <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="modal">{children(onClose)}</div>
    </div>
  )
}

export function Avatar ({ user, size, outline }) {
  const st = { background: user.color }
  if (size) { st.width = size; st.height = size }
  if (outline) st.outline = '2px solid #fff4'
  return <span className="av" title={user.name} style={st}>{(user.name || '?').trim().charAt(0).toUpperCase()}</span>
}
