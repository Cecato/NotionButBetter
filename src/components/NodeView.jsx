// Conteúdo principal de um item da árvore: cabeçalho (ícone + título) + corpo por tipo.
import React, { useEffect, useRef, useState } from 'react'
import PageEditor from './PageEditor'
import Board from './Board'

export default function NodeView ({ ws, node, select, setExp, createNode, pickIcon, focusId, clearFocus }) {
  if (!node) {
    const loading = !ws.allNodes().length
    return <div className="page"><div className="empty">{loading ? '⏳ Sincronizando com seus amigos… (pode levar alguns segundos; o conteúdo aparece sozinho quando alguém estiver online)' : 'Selecione ou crie algo na barra lateral.'}</div></div>
  }
  return (
    <div className={'page' + (node.type === 'board' ? ' wide' : '')}>
      <Head ws={ws} node={node} pickIcon={pickIcon} focus={focusId === node.id} clearFocus={clearFocus} />
      {node.type === 'page' && <PageEditor ws={ws} pageId={node.id} />}
      {node.type === 'folder' && <Folder ws={ws} node={node} select={select} setExp={setExp} createNode={createNode} />}
      {node.type === 'board' && <Board ws={ws} boardId={node.id} />}
    </div>
  )
}

function Head ({ ws, node, pickIcon, focus, clearFocus }) {
  const [val, setVal] = useState(node.title)
  const ref = useRef()
  useEffect(() => { if (document.activeElement !== ref.current) setVal(node.title) }, [node.title])
  useEffect(() => { if (focus && ref.current) { ref.current.focus(); ref.current.select(); clearFocus() } }, [focus])
  return (
    <div className="phead">
      <button className="bigico" onClick={e => pickIcon(e.clientX, e.clientY, node.id)}>{node.icon}</button>
      <input ref={ref} id="title-input" placeholder="Sem título" value={val} onChange={e => { setVal(e.target.value); ws.setNode(node.id, 'title', e.target.value) }} />
    </div>
  )
}

function Folder ({ ws, node, select, setExp, createNode }) {
  const kids = ws.children(node.id)
  return (
    <div>
      <div className="bar">
        <button className="btn" onClick={() => createNode('folder', node.id)}>📁 Nova pasta</button>
        <button className="btn" onClick={() => createNode('page', node.id)}>📄 Nova página</button>
        <button className="btn" onClick={() => createNode('board', node.id)}>✅ Novo quadro</button>
      </div>
      {!kids.length && <div className="empty">Pasta vazia.</div>}
      <div className="grid">
        {kids.map(k => {
          const sub = k.type === 'board' ? `${ws.boardTasks(k.id).length} tarefas` : k.type === 'folder' ? `${ws.children(k.id).length} itens` : 'Página'
          return (
            <div key={k.id} className="gcard" onClick={() => { setExp(s => s.add(node.id)); select(k.id) }}>
              <span className="gi">{k.icon}</span>
              <div><div className="gt">{k.title || 'Sem título'}</div><div className="gs">{sub}</div></div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
