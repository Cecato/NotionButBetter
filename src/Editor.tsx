import { useEffect, useState, type MutableRefObject } from 'react'
import { schema } from './editorSchema'
import {
  filterSuggestionItems,
  insertOrUpdateBlockForSlashMenu,
} from '@blocknote/core/extensions'
import {
  useCreateBlockNote,
  SuggestionMenuController,
  getDefaultReactSlashMenuItems,
} from '@blocknote/react'
import { BlockNoteView } from '@blocknote/mantine'
import { withCollaboration } from '@blocknote/core/yjs'
import { pt } from '@blocknote/core/locales'
import '@blocknote/mantine/style.css'
import { connectDocument, type Session } from './sync'
import { download, upload, type Page } from './model'
export type EditorTools = {
  export: (type: string) => Promise<void>
  import: (file: File) => Promise<void>
  link: (page: Page) => void
}
type Props = {
  page: Page
  pages: Page[]
  epoch: string
  dark: boolean
  name: string
  tools: MutableRefObject<EditorTools | null>
  status: (s: string) => void
}
export default function Editor(props: Props) {
  const [session, setSession] = useState<Session | null>(null)
  useEffect(() => {
    let active = true
    const s = connectDocument(props.epoch, props.page.id)
    const update = () => {
      if (active)
        props.status(
          s.provider.synced
            ? s.provider.hasUnsyncedChanges
              ? 'Salvando…'
              : 'Salvo localmente'
            : 'Conectando…',
        )
    }
    const offline = () => {
      if (active) props.status('Réplica local')
    }
    const ready = () => {
      if (active) {
        setSession(s)
        update()
      }
    }
    s.provider.on('synced', ready)
    s.provider.on('disconnect', offline)
    s.provider.on('unsyncedChanges', update)
    void s.cache.whenSynced.then(() => {
      if (s.doc.getXmlFragment('blocks').length || s.provider.synced) ready()
    })
    return () => {
      active = false
      s.destroy()
    }
  }, [props.epoch, props.page.id])
  return session ? (
    <Content {...props} session={session} />
  ) : (
    <div className="muted loading">Abrindo editor…</div>
  )
}
function Content({
  page,
  pages,
  dark,
  name,
  tools,
  session,
}: Props & { session: Session }) {
  const editor = useCreateBlockNote(
    withCollaboration({
      schema,
      dictionary: pt,
      uploadFile: upload,
      collaboration: {
        fragment: session.doc.getXmlFragment('blocks'),
        provider: { awareness: session.provider.awareness! },
        user: { name, color: '#ba7352' },
      },
    }),
    [session],
  )
  useEffect(() => {
    tools.current = {
      async export(type) {
        const content =
          type === 'md'
            ? await editor.blocksToMarkdownLossy()
            : type === 'html'
              ? await editor.blocksToHTMLLossy()
              : JSON.stringify(editor.document, null, 2)
        download(
          (page.title || 'Documento') + '.' + type,
          type === 'md' ? '# ' + page.title + '\n\n' + content : content,
          type === 'html' ? 'text/html' : 'text/plain',
        )
      },
      async import(file) {
        if (file.name.toLowerCase().endsWith('.zip')) {
          const { importNotion } = await import('./notionImport')
          await importNotion(file, editor, page.id)
          return
        }
        const text = await file.text()
        const blocks = file.name.endsWith('.json')
          ? JSON.parse(text)
          : await editor.tryParseMarkdownToBlocks(text)
        editor.insertBlocks(blocks, editor.document.at(-1)!, 'after')
      },
      link(target) {
        editor.insertBlocks(
          [
            {
              type: 'paragraph',
              content: [
                { type: 'link', href: '/#' + target.id, content: target.title },
              ],
            },
          ],
          editor.document.at(-1)!,
          'after',
        )
      },
    }
    return () => {
      tools.current = null
    }
  }, [editor, page.title])
  return (
    <div
      onKeyDownCapture={(e) => {
        if (
          !page.meta.locked &&
          e.altKey &&
          ['ArrowUp', 'ArrowDown'].includes(e.key)
        ) {
          e.preventDefault()
          e.stopPropagation()
          if (e.key === 'ArrowUp') editor.moveBlocksUp()
          else editor.moveBlocksDown()
          return
        }
        if (
          !page.meta.locked &&
          (e.ctrlKey || e.metaKey) &&
          ((e.shiftKey && e.code === 'KeyZ') || e.code === 'KeyY')
        ) {
          e.preventDefault()
          e.stopPropagation()
          editor.redo()
        }
      }}
    >
      <BlockNoteView
        editor={editor}
        editable={!page.meta.locked}
        theme={dark ? 'dark' : 'light'}
        slashMenu={false}
      >
        <SuggestionMenuController
          triggerCharacter="/"
          getItems={async (query) =>
            filterSuggestionItems(
              [
                ...getDefaultReactSlashMenuItems(editor),
                {
                  title: 'Duas colunas',
                  aliases: ['columns', 'colunas'],
                  group: 'Blocos',
                  onItemClick: () =>
                    insertOrUpdateBlockForSlashMenu(editor, {
                      type: 'columns',
                      children: [{ type: 'paragraph' }, { type: 'paragraph' }],
                    }),
                },
                {
                  title: 'Destaque',
                  aliases: ['callout', 'aviso'],
                  group: 'Blocos',
                  onItemClick: () =>
                    insertOrUpdateBlockForSlashMenu(editor, {
                      type: 'callout',
                    }),
                },
                {
                  title: 'Sumário',
                  aliases: ['toc', 'sumario'],
                  group: 'Blocos',
                  onItemClick: () =>
                    insertOrUpdateBlockForSlashMenu(editor, { type: 'toc' }),
                },
                {
                  title: 'Equação',
                  aliases: ['math', 'latex'],
                  group: 'Blocos',
                  onItemClick: () =>
                    insertOrUpdateBlockForSlashMenu(editor, {
                      type: 'equation',
                    }),
                },
                {
                  title: 'Incorporar',
                  aliases: ['embed'],
                  group: 'Blocos',
                  onItemClick: () =>
                    insertOrUpdateBlockForSlashMenu(editor, { type: 'embed' }),
                },
              ],
              query,
            )
          }
        />
        <SuggestionMenuController
          triggerCharacter="@"
          getItems={async (query) =>
            pages
              .filter((p) =>
                p.title.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
              )
              .map((p) => ({
                title: p.title || 'Sem título',
                group: 'Páginas',
                onItemClick: () =>
                  editor.insertInlineContent([
                    {
                      type: 'link',
                      href: '/#' + p.id,
                      content: p.title || 'Sem título',
                    },
                    ' ',
                  ]),
              }))
          }
        />
      </BlockNoteView>
    </div>
  )
}
