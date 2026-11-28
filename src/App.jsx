import React, { useState, useEffect, useRef } from 'react'
import { ConfigProvider, UIProvider, useConfig } from './hooks'
import { A, saveSettings } from './lib/appdata'
import { Workspace } from './lib/workspace'
import Home from './components/Home'
import Shell from './components/Shell'
import { t } from './lib/i18n'

function Root () {
  const config = useConfig()
  const [ws, setWs] = useState(null)

  const openProject = async (p, isCreator, template) => {
    const w = new Workspace(p, A.settings.profile)
    if (w.loadError) {
      alert(t('err.loadProject', { file: p.file, error: w.loadError }))
      return null
    }
    w.init(isCreator, template)
    A.settings.lastProjectId = p.id; saveSettings()
    setWs(w)
    return w
  }
  // "← Projects" clears the marker, so the next launch lands on the project list.
  const leave = async () => {
    const w = ws; setWs(null)
    A.settings.lastProjectId = null; saveSettings()
    await w.close()
  }

  // On launch, reopen the last project (once) if enabled.
  const booted = useRef(false)
  useEffect(() => {
    if (booted.current) return
    booted.current = true
    const p = config.reopenLastProject && A.settings.profile.name &&
      A.settings.projects.find(x => x.id === A.settings.lastProjectId)
    if (p) openProject(p, false)
  }, [])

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
