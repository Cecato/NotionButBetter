// Cartão "Arquivo do projeto" (aba Configurações): caminho ao vivo, backup, mesclar e mover.
import React from 'react'
import fs from 'fs'
import { A, saveSettings, reveal, openDialog, saveDialog, NBB_FILTER } from '../lib/appdata'
import { useUI, useWsEvent } from '../hooks'

const fmtSize = n => (n < 1024 ? n + ' B' : (n / 1024).toFixed(1) + ' KB')

export default function ProjectFile ({ ws }) {
  const ui = useUI()
  useWsEvent(ws, ['saved', 'fileMoved', 'fileMerged'])
  const exportCopy = async () => {
    const f = await saveDialog({ title: 'Exportar cópia', defaultPath: `${ws.name}-backup.nbb`, filters: NBB_FILTER })
    if (f) { try { ws.exportTo(f); ui.toast('Cópia exportada') } catch (e) { ui.toast('Erro: ' + e.message) } }
  }
  const merge = async () => {
    const f = await openDialog({ title: 'Mesclar arquivo .nbb', filters: NBB_FILTER, properties: ['openFile'] })
    if (f) { try { ws.importBuffer(fs.readFileSync(f)); ui.toast('Arquivo mesclado ao projeto') } catch (e) { ui.toast(e.message) } }
  }
  const move = async () => {
    const f = await saveDialog({ title: 'Novo local do arquivo do projeto', defaultPath: ws.file, filters: NBB_FILTER })
    if (f) { try { ws.moveFileTo(f); saveSettings(); ui.toast('Arquivo movido (o antigo continua onde estava)') } catch (e) { ui.toast('Erro: ' + e.message) } }
  }
  const ls = ws.lastSaved
  return (
    <div className="card">
      <h3>💾 Arquivo do projeto</h3>
      <div className="dim small" style={{ marginBottom: 8 }}>
        Todo o conteúdo (páginas, pastas, tarefas) fica em UM arquivo .nbb, salvo sozinho na pasta <b>projetos</b> ao lado do programa. Copie-o para fazer backup.
        Se você apontar o arquivo para uma pasta sincronizada (Dropbox, Drive, Syncthing, git…), o que chegar pelo arquivo é mesclado ao vivo, sem conflito.
      </div>
      <div className="code" style={{ fontSize: 12 }}>{ws.file}</div>
      <div className="dim small" style={{ marginBottom: 10 }}>
        {ls ? `Salvo às ${new Date(ls.at).toLocaleTimeString()} · ${fmtSize(ls.size)}` : 'Ainda não salvo'}
        {ws.saveError && <span style={{ color: 'var(--danger)' }}> · ⚠️ {ws.saveError}</span>}
      </div>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <button className="btn" onClick={() => reveal(ws.file)}>📂 Mostrar na pasta</button>
        <button className="btn" onClick={exportCopy}>📤 Exportar cópia…</button>
        <button className="btn" onClick={merge}>📥 Mesclar arquivo…</button>
        <button className="btn" onClick={move}>📁 Mudar local…</button>
      </div>
      <div className="dim small" style={{ marginTop: 10 }}>Atenção: o arquivo contém a chave de acesso do projeto — não o publique.</div>
    </div>
  )
}
