import React, { useState } from 'react'
import { useT, useUI, useWsEvent } from '../hooks'

const time = value => value ? new Date(value).toLocaleString() : '—'
export default function Team ({ ws, close }) {
  const t = useT()
  const ui = useUI()
  useWsEvent(ws, ['status', 'members'])
  const [minutes, setMinutes] = useState(60)
  const [code, setCode] = useState('')
  const [issued, setIssued] = useState(null)
  const [busy, setBusy] = useState(false)
  const { team, state, version, online, lastSaved, lastConfirmed, pending, transfers, error } = ws.status
  const project = ws.project.id
  const run = async action => {
    if (busy) return
    setBusy(true)
    try { await action() } catch (e) { ui.toast(e.message) } finally { setBusy(false) }
  }
  if (!team) return null
  return <>
    <h2>{t('secure.team')}</h2>
    <dl className="small">
      <dt>{t('secure.connection')}</dt><dd>{t('secure.state.' + state)}</dd>
      <dt>{t('secure.protocol')}</dt><dd>{version}</dd>
      <dt>{t('secure.lastConfirmed')}</dt><dd>{time(lastConfirmed)}</dd>
      <dt>{t('secure.pending')}</dt><dd>{pending + (ws.pending.length || 0)}</dd>
      <dt>{t('secure.lastSaved')}</dt><dd>{time(lastSaved?.at)}</dd>
      <dt>{t('secure.lease')}</dt><dd>{time(team.expires)}</dd>
      {(error || ws.saveError) && <><dt>{t('secure.error')}</dt><dd role="alert">{ws.saveError || error}</dd></>}
    </dl>
    <h3>{t('secure.members')}</h3>
    {!team.members.length && <p className="dim">{t('secure.waitingAdmission')}</p>}
    {team.members.map(id => {
      const device = online.find(person => person.id === id)
      const self = id === ws.profile.id
      const name = self ? ws.profile.name : device?.name || ws.members.get(id)?.name || id.slice(0, 12)
      return <div className="srow" key={id}>
        <span title={id}>{name} · {t(id === team.owner ? 'secure.owner' : 'secure.editor')} · {t(self || device ? 'secure.online' : 'secure.offline')}</span>
        {team.isOwner && !self && <button className="btn danger small" disabled={busy} onClick={() => {
          if (confirm(t('secure.removeConfirm'))) run(() => window.nbb.removeMember(project, id))
        }}>{t('secure.remove')}</button>}
      </div>
    })}
    {team.isOwner && <>
      <h3>{t('secure.invites')}</h3>
      <p className="dim small">{t('secure.inviteHelp')}</p>
      <form className="row" onSubmit={event => {
        event.preventDefault()
        run(async () => {
          const result = await window.nbb.invite(project, minutes)
          setCode(result)
          setIssued(Date.now())
        })
      }}>
        <input className="field" type="number" required min="1" max="10080" value={minutes} onChange={e => setMinutes(Number(e.target.value))} aria-label={t('secure.minutes')} />
        <button className="btn primary" disabled={busy}>{t('secure.issue')}</button>
      </form>
      {code && <div className="row" style={{ margin: '8px 0' }}>
        <input className="field" aria-label={t('secure.invites')} readOnly value={code} />
        <button className="btn" onClick={() => run(async () => { await window.nbb.copy(code); ui.toast(t('invite.copied')) })}>{t('invite.copy')}</button>
      </div>}
      {team.invites.map(invite => <div className="srow" key={invite.id}>
        <span title={invite.id}>{invite.id.slice(0, 12)} · {time(invite.expires)}</span>
        <button className="btn small danger" disabled={busy} onClick={() => run(async () => {
          await window.nbb.revoke(project, invite.id)
          if (issued !== null) { setCode(''); setIssued(null) }
        })}>{t('secure.revoke')}</button>
      </div>)}
      {!!team.audit.length && <details>
        <summary>{t('secure.audit')}</summary>
        <ul className="small">{team.audit.map((entry, index) => <li key={index}>{time(entry.at)} · {t('secure.audit.' + entry.action)} · {entry.id.slice(0, 12)}</li>)}</ul>
      </details>}
    </>}
    {!!transfers.length && <><h3>{t('secure.transfers')}</h3>
      {transfers.map(transfer => <div className="srow" key={transfer.hash} title={transfer.hash}>
        <code>{transfer.hash.slice(0, 12)}</code> <progress value={transfer.offset} max={transfer.size} />
      </div>)}
    </>}
    <div className="row" style={{ marginTop: 12 }}><button className="btn" onClick={close}>{t('common.close')}</button></div>
  </>
}
