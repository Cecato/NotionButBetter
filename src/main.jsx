import React from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { initAppData } from './lib/appdata'
import { loadConfig } from './lib/config'
import App from './App'

async function boot () {
  await initAppData()
  createRoot(document.getElementById('app')).render(<App initialConfig={loadConfig()} />)
}
boot()
