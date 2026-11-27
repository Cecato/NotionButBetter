const { app, BrowserWindow, ipcMain, shell, Menu, dialog } = require('electron')
const path = require('path')
const fs = require('fs')

// Every instance running at the same time gets its own data folder (profile, id, projects).
// Without this, opening the app twice on one PC = same person, same code, no multiplayer.
function claimUserDir () {
  if (app.commandLine.hasSwitch('user-data-dir')) return null
  const base = app.getPath('userData')
  const alive = pid => { try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } }
  for (let i = 0; i < 20; i++) {
    const dir = i ? `${base}-${i + 1}` : base
    fs.mkdirSync(dir, { recursive: true })
    const lock = path.join(dir, 'instance.lock')
    try {
      const pid = parseInt(fs.readFileSync(lock, 'utf8'), 10)
      if (pid && pid !== process.pid && alive(pid)) continue
    } catch {}
    fs.writeFileSync(lock, String(process.pid))
    return { dir, lock }
  }
  return null
}
const claimed = claimUserDir()
if (claimed) {
  app.setPath('userData', claimed.dir)
  const rm = () => { try { fs.unlinkSync(claimed.lock) } catch {} }
  app.on('quit', rm); process.on('exit', rm)
}

function createWindow () {
  const win = new BrowserWindow({
    width: 1300, height: 820, minWidth: 900, minHeight: 560,
    backgroundColor: '#191919',
    title: 'NotionButBetter',
    autoHideMenuBar: true,
    webPreferences: {
      // Local app that never loads remote content: Node is enabled in the renderer (Yjs runs there)
      nodeIntegration: true,
      contextIsolation: false
    }
  })
  Menu.setApplicationMenu(null)
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'))
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' } })
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type === 'keyDown' && i.key === 'F12') win.webContents.toggleDevTools()
    if (i.type === 'keyDown' && i.control && i.key.toLowerCase() === 'r') win.reload()
  })
}

ipcMain.handle('userData', () => app.getPath('userData'))
ipcMain.handle('documents', () => app.getPath('documents'))
// folder of the .exe (installed/portable) or the project root in development
ipcMain.handle('appDir', () => (app.isPackaged ? path.dirname(process.execPath) : app.getAppPath()))
ipcMain.handle('saveDialog', async (e, opts) => (await dialog.showSaveDialog(BrowserWindow.fromWebContents(e.sender), opts)).filePath || null)
ipcMain.handle('openDialog', async (e, opts) => (await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), opts)).filePaths[0] || null)
ipcMain.handle('reveal', (e, p) => { shell.showItemInFolder(p) })

app.whenReady().then(createWindow)
app.on('window-all-closed', () => app.quit())
