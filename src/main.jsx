import React from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { initAppData } from './lib/appdata'
import { loadConfig } from './lib/config'
import App from './App'
import { setLanguage } from './lib/i18n'

async function boot () {
  await initAppData()
  const config = loadConfig()
  setLanguage(config.language)
  createRoot(document.getElementById('app')).render(<App initialConfig={config} />)
}
boot()
