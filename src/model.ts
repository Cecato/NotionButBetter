export type Field = {
  id: string
  name: string
  type: string
  left?: string
  right?: string
  operator?: string
  source?: string
  relation?: string
  amount?: string
  options?: string[]
}
export type View = {
  id: string
  name: string
  type: string
  hidden?: string[]
  sort?: string
  filter?: string
  group?: string
}
export type Meta = {
  quickLinks?: string[]
  linkedDb?: string
  icon?: string
  cover?: string
  description?: string
  intro?: string
  favorite?: boolean
  template?: boolean
  wide?: boolean
  locked?: boolean
  fields?: Field[]
  views?: View[]
  values?: Record<string, string>
}
export type Page = {
  id: string
  title: string
  kind: 'page' | 'database'
  parent: string | null
  meta: Meta
  position: number
  trashed: number
  created: string
  updated: string
}
export type State = {
  pages: Page[]
  epoch: string
  user?: { name: string; role: string }
  shared?: boolean
}
export function activePages(pages: Page[]) {
  const byId = new Map(pages.map((p) => [p.id, p]))
  return pages.filter((p) => {
    let item: Page | undefined = p
    while (item) {
      if (item.trashed) return false
      item = item.parent ? byId.get(item.parent) : undefined
    }
    return true
  })
}
export async function api<T = any>(
  url: string,
  method = 'GET',
  data?: unknown,
): Promise<T> {
  const r = await fetch('/api/' + url, {
    method,
    headers: data ? { 'Content-Type': 'application/json' } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  })
  if (!r.ok)
    throw Error(
      (await r.json().catch(() => ({}))).error || 'Servidor indisponível.',
    )
  return r.json()
}
export async function upload(file: File) {
  const r = await fetch('/api/files', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      'X-Name': encodeURIComponent(file.name),
      'X-Mime': file.type,
    },
    body: file,
  })
  if (!r.ok) throw Error('Falha ao salvar o arquivo.')
  return (await r.json()).url as string
}
export function coverUrl(key?: string) {
  if (!key) return undefined
  return key.startsWith('/api/files/')
    ? key
    : ['atlas', 'mountain', 'desert', 'night'].includes(key)
      ? '/covers/' + key + '.svg'
      : undefined
}
export function download(name: string, content: string, type: string) {
  const a = document.createElement('a'),
    url = URL.createObjectURL(new Blob([content], { type }))
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export type Actions = {
  open: (id: string) => void
  patch: (id: string, data: Partial<Page>) => Promise<void>
  create: (
    parent?: string | null,
    kind?: string,
    title?: string,
  ) => Promise<string>
  refresh: () => Promise<void>
  notice: (text: string) => void
}
