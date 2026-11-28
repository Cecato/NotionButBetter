// Main content of a tree item: header (icon + title) + body depending on the type.
import React, { useEffect, useRef, useState } from 'react'
import { useT } from '../hooks'
import PageEditor from './PageEditor'
import Board from './Board'

export default function NodeView ({ ws, node, select, setExp, createNode, pickIcon, focusId, clearFocus }) {
  const t = useT()
  if (!node) {
    const loading = !ws.allNodes().length
    return <div className="page"><div className="empty">{loading ? t('node.syncing') : t('node.select')}</div></div>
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

// Title is kept in local state so typing never fights with remote updates.
function Head ({ ws, node, pickIcon, focus, clearFocus }) {
  const t = useT()
  const [val, setVal] = useState(node.title)
  const ref = useRef()
  useEffect(() => { if (document.activeElement !== ref.current) setVal(node.title) }, [node.title])
  useEffect(() => { if (focus && ref.current) { ref.current.focus(); ref.current.select(); clearFocus() } }, [focus])
  return (
    <div className="phead">
      <button className="bigico" onClick={e => pickIcon(e.clientX, e.clientY, node.id)}>{node.icon}</button>
      <input ref={ref} id="title-input" maxLength={4096} onBlur={() => setVal(ws.nodeData(node.id)?.title || '')} placeholder={t('node.titlePh')} value={val} onChange={e => { setVal(e.target.value); ws.setNode(node.id, 'title', e.target.value) }} />
    </div>
  )
}

function Folder ({ ws, node, select, setExp, createNode }) {
  const t = useT()
  const kids = ws.children(node.id)
  return (
    <div>
      <div className="bar">
        <button className="btn" onClick={() => createNode('folder', node.id)}>{t('menu.newFolder')}</button>
        <button className="btn" onClick={() => createNode('page', node.id)}>{t('menu.newPage')}</button>
        <button className="btn" onClick={() => createNode('board', node.id)}>{t('folder.newBoard')}</button>
      </div>
      {!kids.length && <div className="empty">{t('folder.empty')}</div>}
      <div className="grid">
        {kids.map(k => {
          const sub = k.type === 'board' ? t('folder.tasks', { n: ws.boardTasks(k.id).length }) : k.type === 'folder' ? t('folder.items', { n: ws.children(k.id).length }) : t('folder.page')
          return (
            <div key={k.id} className="gcard" onClick={() => { setExp(s => s.add(node.id)); select(k.id) }}>
              <span className="gi">{k.icon}</span>
              <div><div className="gt">{k.title || t('common.untitled')}</div><div className="gs">{sub}</div></div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
