// Estado do app em disco (por instância): perfil do usuário + lista de projetos.
// Arquivo: <userData>/settings.json   (preferências visuais ficam em config.json — ver config.js)
import { ipcRenderer } from 'electron'
import fs from 'fs'
import path from 'path'
import { uid, wrapNbb } from './workspace'

export const COLORS = ['#ff7a7a', '#ffb86b', '#f6e05e', '#7be0a0', '#6bd6e6', '#7aa7ff', '#c39bff', '#ff8ad8']

// objeto mutável compartilhado: { dataDir, docsDir, settingsFile, settings: { profile, projects } }
export const A = { dataDir: '', docsDir: '', settingsFile: '', settings: null }

export async function initAppData () {
  A.dataDir = await ipcRenderer.invoke('userData')
  A.docsDir = await pickProjectsDir()
  A.settingsFile = path.join(A.dataDir, 'settings.json')
  let s
  try { s = JSON.parse(fs.readFileSync(A.settingsFile, 'utf8')) } catch { s = {} }
  s.profile = s.profile || { id: uid(), name: '', color: COLORS[Math.floor(Math.random() * COLORS.length)] }
  s.projects = s.projects || []
  A.settings = s
  s.projects.forEach(ensureFile)
  saveSettings()
}

// Pasta padrão dos projetos: "projetos" ao lado do .exe (nada para configurar, fácil de copiar/backup).
// Se a pasta do exe não for gravável (ex.: Program Files), cai para Documentos/NotionButBetter.
async function pickProjectsDir () {
  const tryDir = d => { try { fs.mkdirSync(d, { recursive: true }); const t = path.join(d, '.write-test'); fs.writeFileSync(t, ''); fs.unlinkSync(t); return d } catch { return null } }
  return tryDir(path.join(await ipcRenderer.invoke('appDir'), 'projetos')) || tryDir(path.join(await ipcRenderer.invoke('documents'), 'NotionButBetter')) || path.join(A.dataDir, 'projetos')
}

export function saveSettings () { fs.writeFileSync(A.settingsFile, JSON.stringify(A.settings, null, 2)) }

export function ensureFileName (p) {
  const safe = (p.name || 'projeto').replace(/[^\w\- ]+/g, '').trim().slice(0, 40) || 'projeto'
  p.file = path.join(A.docsDir, `${safe}-${p.id.slice(0, 4)}.nbb`)
}

// cada projeto = 1 arquivo .nbb com TODO o conteúdo (backup / sync por pasta)
export function ensureFile (p) {
  if (p.file) return
  ensureFileName(p)
  const legacy = path.join(A.dataDir, 'projects', p.id + '.ydoc') // versão 1.0.0
  try {
    if (fs.existsSync(legacy) && !fs.existsSync(p.file)) {
      fs.mkdirSync(A.docsDir, { recursive: true })
      fs.writeFileSync(p.file, wrapNbb(p.name, p.key, fs.readFileSync(legacy)))
    }
  } catch (e) { console.error('migrate', e) }
}

export const reveal = file => ipcRenderer.invoke('reveal', file)
export const openDialog = opts => ipcRenderer.invoke('openDialog', opts)
export const saveDialog = opts => ipcRenderer.invoke('saveDialog', opts)
export const NBB_FILTER = [{ name: 'Projeto NotionButBetter', extensions: ['nbb'] }]
