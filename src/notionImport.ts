import { unzipSync, strFromU8 } from 'fflate'
import type { BlockNoteEditor } from '@blocknote/core'
import { blocksToYDoc } from '@blocknote/core/yjs'
import { encodeStateAsUpdate } from 'yjs'
import { api } from './model'
function base64(bytes: Uint8Array) {
  let value = ''
  for (let i = 0; i < bytes.length; i += 8192)
    value += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(value)
}
export async function importNotion(
  file: File,
  editor: BlockNoteEditor<any, any, any>,
  parent: string,
) {
  let total = 0
  const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter(entry) {
      if (entry.name.startsWith('__MACOSX/') || entry.name.endsWith('/'))
        return false
      total += entry.originalSize
      if (total > 48 * 1024 * 1024)
        throw Error(
          'O pacote excede 48 MiB descompactados. Divida a exportação.',
        )
      return true
    },
  })
  const paths = Object.keys(entries).filter(
    (p) =>
      !p.split('/').some((k) => k === '..' || k === '.') && !p.startsWith('/'),
  )
  const docs = paths
    .filter((p) => /\.md$/i.test(p))
    .sort((a, b) => a.split('/').length - b.split('/').length)
  if (!docs.length)
    throw Error('O ZIP precisa conter páginas exportadas em Markdown.')
  const ids = new Map(paths.map((p) => [p, crypto.randomUUID()])),
    assets = new Set<string>()
  const pages = []
  for (const path of docs) {
    const parts = path.split('/'),
      raw = strFromU8(entries[path]),
      lines = raw.split(/\r?\n/)
    const title = lines[0].startsWith('# ')
      ? lines.shift()!.slice(2)
      : parts.at(-1)!.replace(/(?: [0-9a-f]{32})?\.md$/i, '')
    const markdown = lines
      .join('\n')
      .replace(/\]\(([^)]+)\)/g, (original, target: string) => {
        if (/^(?:[a-z]+:|\/|#)/i.test(target)) return original
        let resolved: string
        try {
          resolved = decodeURIComponent(
            new URL(
              target,
              'https://atlas.invalid/' +
                path.split('/').map(encodeURIComponent).join('/'),
            ).pathname.slice(1),
          )
        } catch {
          return original
        }
        const id = ids.get(resolved)
        if (!id) return original
        if (/\.md$/i.test(resolved)) return '](/#' + id + ')'
        assets.add(resolved)
        return '](/api/files/' + id + ')'
      })
    const blocks = await editor.tryParseMarkdownToBlocks(markdown || ' '),
      doc = blocksToYDoc(editor, blocks, 'blocks')
    let parentId = parent
    for (let n = parts.length - 1; n > 0; n--) {
      const ancestor = ids.get(parts.slice(0, n).join('/') + '.md')
      if (ancestor) {
        parentId = ancestor
        break
      }
    }
    pages.push({
      id: ids.get(path),
      parent: parentId,
      title,
      doc: base64(encodeStateAsUpdate(doc)),
    })
    doc.destroy()
  }
  const files = [...assets].map((path) => ({
    id: ids.get(path),
    name: path.split('/').at(-1),
    data: base64(entries[path]),
  }))
  await api('import/notion', 'POST', { pages, files })
  return pages.length
}
