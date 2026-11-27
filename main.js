const { app, BrowserWindow, ipcMain, shell, Menu } = require('electron')
const path = require('path')

function createWindow () {
  const win = new BrowserWindow({
    width: 1300, height: 820, minWidth: 900, minHeight: 560,
    backgroundColor: '#191919',
    title: 'NotionButBetter',
    webPreferences: {
      // App local, nunca carrega conteúdo remoto: Node liberado no renderer (Yjs + P2P rodam lá)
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

app.whenReady().then(createWindow)
app.on('window-all-closed', () => app.quit())
