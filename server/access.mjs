import { createHash, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
export function access(file, origin) {
  const users = file ? JSON.parse(readFileSync(file, 'utf8')) : null
  if (origin && !users)
    throw Error('Configure ATLAS_USERS para habilitar a origem pública.')
  if (
    users &&
    (!Array.isArray(users) ||
      !users.length ||
      users.some(
        (u) =>
          !u.name ||
          !['admin', 'editor', 'reader'].includes(u.role) ||
          !/^([a-f0-9]{64})$/.test(u.hash),
      ))
  )
    throw Error('Cadastro de usuários inválido.')
  const sessions = new Map(),
    local = { name: 'Local', role: 'admin' }
  const cookie = (value, ttl) =>
    'atlas_session=' +
    value +
    '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
    ttl +
    (origin ? ' ; Secure' : '')
  function who(req) {
    if (!users) return local
    const token = (req.headers.cookie || '')
      .split('; ')
      .find((x) => x.startsWith('atlas_session='))
      ?.slice(14)
    const session = sessions.get(token)
    if (session && session.until > Date.now()) return session.user
    sessions.delete(token)
    return null
  }
  function middleware(req, res, next) {
    if (req.path === '/entrar' && users && req.method === 'POST') {
      const hash = createHash('sha256')
          .update(String(req.body?.key || ''))
          .digest('hex'),
        user = users.find((u) => u.hash === hash)
      if (!user)
        return res
          .status(401)
          .type('text')
          .send('Chave inválida. Volte para tentar novamente.')
      const token = randomBytes(32).toString('hex')
      for (const [id, s] of sessions)
        if (s.until <= Date.now()) sessions.delete(id)
      sessions.set(token, {
        user: { name: user.name, role: user.role },
        until: Date.now() + 86400000,
      })
      return res.set('Set-Cookie', cookie(token, 86400)).redirect(303, '/')
    }
    const user = who(req)
    if (!user) {
      if (req.path.startsWith('/api/'))
        return res.status(401).json({ error: 'Entre novamente no workspace.' })
      return res
        .type('html')
        .send(
          '<!doctype html><html lang="pt-BR"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Entrar · Atlas</title><main style="max-width:24rem;margin:15vh auto;font:16px system-ui"><img width=40 alt="" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 40 40%22%3E%3Crect width=%2240%22 height=%2240%22 rx=%228%22 fill=%22%23325347%22/%3E%3Cpath d=%22m8 30 12-23 12 23h-6l-6-13-6 13z%22 fill=%22white%22/%3E%3C/svg%3E"><h1>Entrar no Atlas</h1><form method=post action=/entrar><label>Chave pessoal <input required autofocus type=password name=key autocomplete=current-password></label> <button>Entrar</button></form></main></html>',
        )
    }
    req.user = user
    if (req.path === '/api/logout' && req.method === 'POST') {
      sessions.delete(
        (req.headers.cookie || '').match(/(?:^|; )atlas_session=([^;]+)/)?.[1],
      )
      return res.set('Set-Cookie', cookie('', 0)).json({ ok: true })
    }
    if (
      (user.role === 'reader' && !['GET', 'HEAD'].includes(req.method)) ||
      (req.path === '/api/backup' && user.role !== 'admin')
    )
      return res
        .status(403)
        .json({ error: 'Seu perfil não permite esta operação.' })
    next()
  }
  return { who, middleware }
}
