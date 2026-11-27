// Block page editor (text, headings, list, to-do, quote, code) with collaborative editing.
// Data: ws.blocks(pageId) = Y.Array of Y.Map { id, type, checked, text: Y.Text }
import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { LOCAL } from '../lib/workspace'
import { useForce, useT, useUI } from '../hooks'
import YTextarea from './YTextarea'

// [type, i18n label key]
export const BLOCK_TYPES = [
  ['text', 'block.text'], ['h1', 'block.h1'], ['h2', 'block.h2'], ['h3', 'block.h3'],
  ['bullet', 'block.bullet'], ['todo', 'block.todo'], ['quote', 'block.quote'], ['code', 'block.code']
]
// markdown shortcuts: a prefix typed at the start of a "text" block turns it into that type
const MD = [['### ', 'h3'], ['## ', 'h2'], ['# ', 'h1'], ['- ', 'bullet'], ['* ', 'bullet'], ['[] ', 'todo'], ['> ', 'quote'], ['```', 'code']]

export default function PageEditor ({ ws, pageId }) {
  const arr = useMemo(() => ws.blocks(pageId), [ws, pageId])
  const force = useForce()
  const refs = useRef(new Map()) // blockId -> textarea
  const pending = useRef(null) // focus to apply after the next render
  useEffect(() => { arr.observe(force); return () => arr.unobserve(force) }, [arr])
  useEffect(() => { if (!arr.length) ws.addBlock(pageId, 0) }, [arr, arr.length])
  useLayoutEffect(() => {
    const p = pending.current; if (!p) return
    const ta = refs.current.get(p.id); if (!ta) return
    pending.current = null; placeCaret(ta, p.where)
  })

  const api = {
    ws, arr, pageId, refs,
    idx: m => arr.toArray().indexOf(m),
    focusBlock (i, where) {
      const m = arr.get(i); if (!m) return
      const id = m.get('id'); const ta = refs.current.get(id)
      if (ta) { const t = m.get('text').toString(); if (ta.value !== t) { ta.value = t; ta.dispatchEvent(new Event('autosize')) } placeCaret(ta, where) } else pending.current = { id, where }
    },
    move (m, d) {
      const i = api.idx(m); const j = i + d
      if (j < 0 || j >= arr.length) return
      const text = m.get('text').toString(); const type = m.get('type'); const ck = m.get('checked')
      ws.doc.transact(() => { arr.delete(i, 1) }, LOCAL)
      const nm = ws.addBlock(pageId, j, type, text)
      if (ck) ws.doc.transact(() => nm.set('checked', true), LOCAL)
      pending.current = { id: nm.get('id'), where: 'end' }
    }
  }
  const items = arr.toArray()
  return (
    <div>
      <div className="blocks">{items.map(m => <Block key={m.get('id')} m={m} api={api} />)}</div>
      <div className="pad" onClick={() => {
        const its = arr.toArray(); const last = its[its.length - 1]
        if (last && last.get('type') === 'text' && !last.get('text').length) api.focusBlock(its.length - 1, 'end')
        else { ws.addBlock(pageId, its.length, 'text', ''); api.focusBlock(its.length, 'end') }
      }} />
    </div>
  )
}

function placeCaret (ta, where) {
  ta.focus()
  const p = where === 'end' ? ta.value.length : where === 'start' ? 0 : where
  ta.setSelectionRange(p, p)
}

function Block ({ m, api }) {
  const { ws, arr, pageId } = api
  const t = useT()
  const ui = useUI()
  const force = useForce()
  useEffect(() => { m.observe(force); return () => m.unobserve(force) }, [m])
  const id = m.get('id'); const type = m.get('type'); const checked = !!m.get('checked'); const ytext = m.get('text')
  const setType = t => ws.doc.transact(() => { m.set('type', t) }, LOCAL)
  const ph = { text: t('block.phText'), h1: t('block.phH1'), h2: t('block.phH2'), h3: t('block.phH3') }[type] || ''

  const onInput = e => {
    const ta = e.currentTarget; const v = ta.value
    if (type !== 'text') return
    if (v === '/') {
      const r = ta.getBoundingClientRect()
      ui.showMenu(r.left, r.bottom + 4, BLOCK_TYPES.map(([tt, l]) => ({ label: t(l), run: () => { ws.doc.transact(() => { ytext.delete(0, ytext.length) }, LOCAL); ta.value = ''; setType(tt); ta.focus() } })))
      return
    }
    for (const [pre, nt] of MD) {
      if (v.startsWith(pre) && ta.selectionStart === pre.length) {
        ws.doc.transact(() => { ytext.delete(0, pre.length) }, LOCAL)
        ta.value = v.slice(pre.length); ta.setSelectionRange(0, 0)
        setType(nt); return
      }
    }
  }

  const onKeyDown = ev => {
    const ta = ev.currentTarget; const i = api.idx(m)
    if (ev.key === 'Enter' && !ev.shiftKey && type !== 'code' && !ev.nativeEvent.isComposing) {
      ev.preventDefault()
      const v = ta.value; const pos = ta.selectionStart
      if ((type === 'bullet' || type === 'todo' || type === 'quote') && v === '') { setType('text'); return }
      const tail = v.slice(ta.selectionEnd)
      ws.doc.transact(() => { ytext.delete(pos, ytext.length - pos) }, LOCAL)
      ta.value = v.slice(0, pos); ta.dispatchEvent(new Event('autosize'))
      ws.addBlock(pageId, i + 1, type === 'bullet' || type === 'todo' ? type : 'text', tail)
      api.focusBlock(i + 1, 0)
    } else if (ev.key === 'Backspace' && ta.selectionStart === 0 && ta.selectionEnd === 0) {
      if (type !== 'text') { ev.preventDefault(); setType('text') } else if (i > 0) {
        ev.preventDefault()
        const pt = arr.get(i - 1).get('text'); const plen = pt.length
        ws.doc.transact(() => { if (ytext.length) pt.insert(plen, ytext.toString()); arr.delete(i, 1) }, LOCAL)
        api.focusBlock(i - 1, plen)
      }
    } else if (ev.key === 'ArrowUp' && ta.selectionStart === 0 && i > 0 && !ev.shiftKey) { ev.preventDefault(); api.focusBlock(i - 1, 'end') }
    else if (ev.key === 'ArrowDown' && ta.selectionEnd === ta.value.length && i < arr.length - 1 && !ev.shiftKey) { ev.preventDefault(); api.focusBlock(i + 1, 0) }
    else if (ev.key === 'Tab' && type === 'code') {
      ev.preventDefault(); const p = ta.selectionStart
      ws.doc.transact(() => { ytext.insert(p, '  ') }, LOCAL); ta.value = ytext.toString(); ta.setSelectionRange(p + 2, p + 2); ta.dispatchEvent(new Event('autosize'))
    }
  }

  const handleMenu = e => {
    const i = api.idx(m)
    ui.showMenu(e.clientX, e.clientY, [
      ...BLOCK_TYPES.map(([bt, l]) => ({ label: t(l), run: () => setType(bt) })), '-',
      { label: t('block.up'), run: () => api.move(m, -1) },
      { label: t('block.down'), run: () => api.move(m, 1) },
      { label: t('block.delete'), danger: true, run: () => { ws.removeBlock(pageId, i); if (!arr.length) ws.addBlock(pageId, 0) } }
    ])
  }

  return (
    <div className="block" data-type={type} data-checked={checked}>
      <button className="handle" title={t('block.options')} onClick={handleMenu}>⋮⋮</button>
      <span className="mark" style={{ display: type === 'bullet' ? '' : 'none' }}>•</span>
      {type === 'todo' && <input type="checkbox" checked={checked} onChange={e => ws.doc.transact(() => m.set('checked', e.target.checked), LOCAL)} />}
      <YTextarea ytext={ytext} placeholder={ph} onInput={onInput} onKeyDown={onKeyDown}
        innerRef={r => { if (r) api.refs.current.set(id, r); else api.refs.current.delete(id) }} />
    </div>
  )
}
