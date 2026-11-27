import React, { useState } from 'react'
import { ConfigProvider, UIProvider } from './hooks'
import { A } from './lib/appdata'
import { Workspace } from './lib/workspace'
import Home from './components/Home'
import Shell from './components/Shell'

function Root () {
  const [ws, setWs] = useState(null)

  const openProject = async (p, isCreator, template) => {
    const w = new Workspace(p, A.settings.profile)
    if (w.loadError) {
      alert('Não consegui ler o arquivo do projeto:\n' + p.file + '\n\n' + w.loadError + '\n\nO arquivo NÃO foi alterado.')
      return null
    }
    w.init(isCreator, template)
    setWs(w)
    return w
  }
  const leave = async () => { const w = ws; setWs(null); await w.close() }

  if (ws) return <Shell key={ws.project.id} ws={ws} onLeave={leave} />
  return <Home onOpen={openProject} />
}

export default function App ({ initialConfig }) {
  return (
    <ConfigProvider initial={initialConfig}>
      <UIProvider><Root /></UIProvider>
    </ConfigProvider>
  )
}
