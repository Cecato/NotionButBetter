const { bytes, hex, hash, sign, verify } = require('./crypto')

const LEASE_MS = 10 * 60_000
const MAX_INVITE_MS = 7 * 86400_000
const PREFIX = 'nbb2-'
const MAX_MEMBERS = 64
const MAX_INVITES = 64

function issueInvite (device, project, minutes, now = Date.now()) {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes * 60_000 > MAX_INVITE_MS) throw new Error('Invalid invitation lifetime')
  const body = [project, device.id, bytes().toString('hex'), now + minutes * 60_000]
  return { body, sig: sign(device, 'invite', body) }
}
function parseInvite (code, now = Date.now()) {
  if (typeof code !== 'string' || code.length > 1024 || !/^nbb2-[\w-]+$/.test(code)) throw new Error('A secure invitation is required')
  return validateInvite(JSON.parse(Buffer.from(code.slice(PREFIX.length), 'base64url').toString()), now)
}
function validateInvite (ticket, now = Date.now()) {
  if (!Array.isArray(ticket?.body) || ticket.body.length !== 4) throw new Error('Invalid invitation')
  const [project, owner, token, expires] = ticket.body
  if (!hex(project) || !hex(owner) || !hex(token) || !Number.isSafeInteger(expires) || expires > now + MAX_INVITE_MS + 60_000 ||
      !verify(owner, 'invite', ticket.body, ticket.sig)) throw new Error('Invalid invitation')
  if (expires <= now) throw new Error('Invitation expired')
  return { body: ticket.body, sig: ticket.sig }
}
const encodeInvite = ticket => PREFIX + Buffer.from(JSON.stringify(ticket)).toString('base64url')
const inviteId = ticket => hash(ticket.body[2])

function makeRoster (device, project, revision, members, now = Date.now()) {
  const body = [project, device.id, revision, now + LEASE_MS, [...members].sort()]
  return { body, sig: sign(device, 'roster', body) }
}
function validRoster (roster, project, owner, now = Date.now(), historical = false) {
  if (!Array.isArray(roster?.body) || roster.body.length !== 5) return false
  const [p, o, revision, expires, members] = roster.body
  return p === project && o === owner && Number.isSafeInteger(revision) && revision >= 1 &&
    Number.isSafeInteger(expires) && (historical || (expires > now && expires <= now + LEASE_MS + 60_000)) &&
    Array.isArray(members) && members.length <= MAX_MEMBERS &&
    members.includes(owner) && members.every((id, index) => hex(id) && (!index || members[index - 1] < id)) &&
    verify(owner, 'roster', roster.body, roster.sig)
}

class Authority {
  constructor (device, project, owner, state, persist, now = Date.now) {
    this.device = device
    this.project = project
    this.owner = owner
    this.persist = persist
    this.now = now
    this.state = state || { roster: null, invites: {}, audit: [] }
    if (this.state.roster && !validRoster(this.state.roster, project, owner, this.now(), true)) throw new Error('Invalid persisted roster')
    if (this.isOwner) this.refresh()
  }
  get isOwner () { return this.device.id === this.owner }
  get roster () { return this.state.roster }
  get members () { return this.roster?.body[4] || [] }
  allowed (id) { return this.roster?.body[3] > this.now() && this.members.includes(id) }
  commit (patch, entry) {
    const next = { ...this.state, ...patch }
    if (entry) next.audit = [...next.audit.slice(-999), { ...entry, at: this.now() }]
    this.persist(next)
    this.state = next
  }
  nextRoster (members) {
    if (!this.isOwner) throw new Error('Owner access required')
    return makeRoster(this.device, this.project, (this.roster?.body[2] || 0) + 1, members, this.now())
  }
  refresh () {
    if (!this.isOwner) return false
    if (this.roster?.body[3] > this.now() + LEASE_MS / 2) return false
    this.commit({ roster: this.nextRoster(this.roster ? this.members : [this.owner]) })
    return true
  }
  adopt (roster) {
    if (!validRoster(roster, this.project, this.owner, this.now())) throw new Error('Invalid authorization lease')
    if (this.isOwner || roster.body[2] <= (this.roster?.body[2] || 0)) return false
    this.commit({ roster })
    return true
  }
  issue (minutes) {
    if (!this.isOwner) throw new Error('Owner access required')
    const ticket = issueInvite(this.device, this.project, minutes, this.now())
    const invites = Object.fromEntries(Object.entries(this.state.invites).filter(([, v]) => v.expires > this.now()))
    if (Object.keys(invites).length >= MAX_INVITES) throw new Error('Too many outstanding invitations')
    const id = inviteId(ticket)
    invites[id] = { expires: ticket.body[3], status: 'pending' }
    this.commit({ invites }, { action: 'invite', id })
    return encodeInvite(ticket)
  }
  admit (deviceId, candidate) {
    if (!this.isOwner || !hex(deviceId)) throw new Error('Owner access required')
    const ticket = validateInvite(candidate, this.now())
    const id = inviteId(ticket)
    const record = this.state.invites[id]
    if (ticket.body[0] !== this.project || ticket.body[1] !== this.owner || record?.status !== 'pending') {
      // Idempotent retry by the same authenticated device after a lost admission response.
      if (record?.status === 'used' && record.deviceId === deviceId && this.members.includes(deviceId)) return
      throw new Error('Invitation unavailable')
    }
    if (!this.members.includes(deviceId) && this.members.length >= MAX_MEMBERS) throw new Error('Too many members')
    const members = Array.from(new Set([...this.members, deviceId]))
    this.commit({
      roster: this.nextRoster(members),
      invites: { ...this.state.invites, [id]: { ...record, status: 'used', deviceId } }
    }, { action: 'admit', id: deviceId })
  }
  revokeInvite (id) {
    if (!this.isOwner || !hex(id) || this.state.invites[id]?.status !== 'pending') throw new Error('Pending invitation required')
    this.commit({ invites: { ...this.state.invites, [id]: { ...this.state.invites[id], status: 'revoked' } } }, { action: 'revoke-invite', id })
  }
  remove (id) {
    if (!this.isOwner || id === this.owner || !this.members.includes(id)) throw new Error('Cannot remove device')
    this.commit({ roster: this.nextRoster(this.members.filter(member => member !== id)) }, { action: 'remove', id })
  }
  summary () {
    return {
      owner: this.owner, isOwner: this.isOwner, members: this.members, expires: this.roster?.body[3] || null,
      invites: Object.entries(this.state.invites).filter(([, v]) => v.status === 'pending' && v.expires > this.now()).map(([id, v]) => ({ id, expires: v.expires })),
      audit: this.state.audit.slice(-30)
    }
  }
}
module.exports = { Authority, parseInvite, validRoster, LEASE_MS }
