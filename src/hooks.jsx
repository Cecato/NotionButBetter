// Shared contexts and hooks: Config (live config.json), UI (menus, modals, toast), i18n and Yjs subscriptions.
import React, { createContext, useCallback, useContext, useEffect, useReducer, useRef, useState } from 'react'
import fs from 'fs'
import { applyConfig, configFile, loadConfig, parseConfigText, writeConfig, DEFAULT_CONFIG } from './lib/config'
import { Menu, Modal } from './components/overlays'
import { setLanguage, t } from './lib/i18n'

// ---------- re-render when something in Yjs / the Workspace changes ----------
export function useForce () { return useReducer(x => x + 1, 0)[1] }

// re-render (small debounce) when the Workspace emits one of the events
export function useWsEvent (ws, events) {
  const force = useForce()
  useEffect(() => {
    let t = null
    const f = () => { if (t) return; t = setTimeout(() => { t = null; force() }, 30) }
    events.forEach(e => ws.on(e, f))
    return () => { clearTimeout(t); events.forEach(e => ws.off(e, f)) }
  }, [ws])
}

// re-render when a Yjs type (Map/Array/Text) changes (deep)
export function useYDeep (type, immediate = false) {
  const force = useForce()
  useEffect(() => {
    if (!type) return
    let t = null
    const f = () => { if (immediate) return force(); if (t) return; t = setTimeout(() => { t = null; force() }, 30) }
    type.observeDeep(f)
    return () => { clearTimeout(t); type.unobserveDeep(f) }
  }, [type])
}

// ---------- Config ----------
const ConfigCtx = createContext(null)
export const useConfig = () => useContext(ConfigCtx)

export function ConfigProvider ({ initial, children }) {
  const [config, setConfig] = useState(initial)
  setLanguage(config.language) // idempotent; must run before children render
  const lastText = useRef('')
  useEffect(() => { applyConfig(config) }, [config])
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const f = () => applyConfig(config)
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [config])

  // live reload when the file changes on disk
  useEffect(() => {
    let timer
    let watcher
    const read = () => {
      try {
        const text = fs.readFileSync(configFile(), 'utf8')
        if (text === lastText.current) return
        lastText.current = text
        setConfig(parseConfigText(text))
      } catch { /* half-written JSON while editing: ignore */ }
    }
    try {
      lastText.current = fs.readFileSync(configFile(), 'utf8')
      watcher = fs.watch(configFile(), () => { clearTimeout(timer); timer = setTimeout(read, 250) })
      watcher.on('error', () => {})
    } catch {}
    return () => { clearTimeout(timer); watcher && watcher.close() }
  }, [])

  const update = useCallback(patch => {
    setConfig(prev => {
      const next = { ...prev, ...patch }
      if (patch.colors) next.colors = { ...prev.colors, ...patch.colors }
      lastText.current = writeConfig(next)
      return next
    })
  }, [])
  const reset = useCallback(() => { const c = JSON.parse(JSON.stringify(DEFAULT_CONFIG)); lastText.current = writeConfig(c); setConfig(c) }, [])
  return <ConfigCtx.Provider value={{ config, update, reset, reload: () => { lastText.current = ''; setConfig(loadConfig()) } }}>{children}</ConfigCtx.Provider>
}

// ---------- i18n: components that call useT() re-render when the language changes ----------
export function useT () { useConfig(); return t }

// ---------- UI: menu, modal, toast ----------
const UICtx = createContext(null)
export const useUI = () => useContext(UICtx)

export function UIProvider ({ children }) {
  const [menu, setMenu] = useState(null)
  const [modals, setModals] = useState([])
  const [toastMsg, setToastMsg] = useState('')
  const toastTimer = useRef()
  const idRef = useRef(0)

  const api = useRef({}).current
  api.showMenu = (x, y, items, extra) => setMenu({ x, y, items, extra })
  api.closeMenu = () => setMenu(null)
  api.toast = msg => { setToastMsg(msg); clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToastMsg(''), 2400) }
  // render: (close) => JSX
  api.openModal = render => {
    const id = ++idRef.current
    setModals(m => [...m, { id, render }])
    return () => setModals(m => m.filter(x => x.id !== id))
  }
  return (
    <UICtx.Provider value={api}>
      {children}
      {menu && <Menu {...menu} onClose={() => setMenu(null)} />}
      {modals.map(m => <Modal key={m.id} onClose={() => setModals(ms => ms.filter(x => x.id !== m.id))}>{close => m.render(close)}</Modal>)}
      <div id="toast" className={toastMsg ? 'show' : ''}>{toastMsg}</div>
    </UICtx.Provider>
  )
}
