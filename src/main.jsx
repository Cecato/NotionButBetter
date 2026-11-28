import React from 'react'
import { createRoot } from 'react-dom/client'
import './tokens.css'
import './styles.css'
import './surfaces.css'
import { initAppData } from './lib/appdata'
import { loadConfig } from './lib/config'
import App from './App'
import { setLanguage } from './lib/i18n'

async function boot () {
  await initAppData()
  const config = await loadConfig()
  setLanguage(config.language)
  createRoot(document.getElementById('app')).render(<App initialConfig={config} />)
}
boot().catch(error => { document.getElementById('app').textContent = error.message; console.error(error) })
