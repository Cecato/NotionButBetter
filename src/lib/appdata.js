// Per-instance app state on disk: user profile + project list.
// File: <userData>/settings.json   (visual preferences live in config.json — see config.js)
import { ipcRenderer } from 'electron'
import fs from 'fs'
import path from 'path'
import { uid, wrapNbb } from './workspace'

export const COLORS = ['#ff7a7a', '#ffb86b', '#f6e05e', '#7be0a0', '#6bd6e6', '#7aa7ff', '#c39bff', '#ff8ad8']

// shared mutable object: { dataDir, projectsDir, settingsFile, settings: { profile, projects } }
export const A = { dataDir: '', projectsDir: '', settingsFile: '', settings: null }

export async function initAppData () {
  A.dataDir = await ipcRenderer.invoke('userData')
  A.projectsDir = await pickProjectsDir()
  A.settingsFile = path.join(A.dataDir, 'settings.json')
  let s
  try { s = JSON.parse(fs.readFileSync(A.settingsFile, 'utf8')) } catch { s = {} }
  s.profile = s.profile || { id: uid(), name: '', color: COLORS[Math.floor(Math.random() * COLORS.length)] }
  s.projects = s.projects || []
  A.settings = s
  s.projects.forEach(ensureFile)
  saveSettings()
}

// Default projects folder: "projects" next to the .exe (nothing to configure, easy to copy/back up).
// If the exe folder is not writable (e.g. Program Files), falls back to Documents/NotionButBetter.
async function pickProjectsDir () {
  const tryDir = d => { try { fs.mkdirSync(d, { recursive: true }); const t = path.join(d, '.write-test'); fs.writeFileSync(t, ''); fs.unlinkSync(t); return d } catch { return null } }
  return tryDir(path.join(await ipcRenderer.invoke('appDir'), 'projects')) || tryDir(path.join(await ipcRenderer.invoke('documents'), 'NotionButBetter')) || path.join(A.dataDir, 'projects')
}

export function saveSettings () { fs.writeFileSync(A.settingsFile, JSON.stringify(A.settings, null, 2)) }

export function ensureFileName (p) {
  const safe = (p.name || 'project').replace(/[^\p{L}\p{N}\- _]+/gu, '').trim().slice(0, 40) || 'project'
  p.file = path.join(A.projectsDir, `${safe}-${p.id.slice(0, 4)}.nbb`)
}

// each project = ONE .nbb file with ALL its content (backup / folder sync)
export function ensureFile (p) {
  if (p.file) return
  ensureFileName(p)
  const legacy = path.join(A.dataDir, 'projects', p.id + '.ydoc') // v1.0.0 format
  try {
    if (fs.existsSync(legacy) && !fs.existsSync(p.file)) {
      fs.mkdirSync(A.projectsDir, { recursive: true })
      fs.writeFileSync(p.file, wrapNbb(p.name, p.key, fs.readFileSync(legacy)))
    }
  } catch (e) { console.error('migrate', e) }
}

export const reveal = file => ipcRenderer.invoke('reveal', file)
export const openDialog = opts => ipcRenderer.invoke('openDialog', opts)
export const saveDialog = opts => ipcRenderer.invoke('saveDialog', opts)
export const NBB_FILTER = [{ name: 'NotionButBetter project', extensions: ['nbb'] }]
