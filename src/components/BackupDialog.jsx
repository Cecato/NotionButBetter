import React, { useState } from 'react'
import { useT } from '../hooks'

export default function BackupDialog ({ close, operation }) {
  const t = useT()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <form onSubmit={async event => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try { await operation(password); close() } catch (e) { setError(e.message) } finally { setBusy(false) }
  }}>
    <h2>{t('secure.backupPassword')}</h2>
    <p className="dim">{t('secure.backupHelp')}</p>
    <input className="field" type="password" minLength={12} maxLength={256} required autoFocus
      aria-label={t('secure.backupPassword')} value={password} onChange={e => setPassword(e.target.value)} />
    {error && <p role="alert">{error}</p>}
    <div className="row" style={{ marginTop: 12 }}>
      <button className="btn primary" disabled={busy}>{t('secure.continue')}</button>
      <button type="button" className="btn" onClick={close}>{t('common.close')}</button>
    </div>
  </form>
}
