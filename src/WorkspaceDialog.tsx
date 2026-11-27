import { useEffect, useState } from 'react'
import {
  Search,
  FileText,
  Table2,
  Undo2,
  Download,
  BookCopy,
  ChevronRight,
  FilePlus2,
  Upload,
  Trash2,
} from 'lucide-react'
import { api, coverUrl, upload, type Page, type Actions } from './model'
import { PageIcon, iconNames } from './Icons'
import { Dialog } from './ui'
import type { EditorTools } from './Editor'
type Props = {
  mode: string
  close: () => void
  show: (s: string) => void
  pages: Page[]
  all: Page[]
  page?: Page
  parent?: string
  a: Actions
  tools: EditorTools | null
  dark: boolean
  setDark: (v: boolean) => void
  name: string
  setName: (s: string) => void
  font: string
  setFont: (s: string) => void
}
const names: Record<string, string> = {
  search: 'Buscar no workspace',
  settings: 'Configurações',
  new: 'Nova página',
  trash: 'Lixeira',
  templates: 'Modelos',
  icon: 'Ícone da página',
  cover: 'Capa da página',
  move: 'Mover página',
  history: 'Histórico de versões',
  link: 'Inserir link para página',
  quick: 'Editar acesso rápido',
  export: 'Importar e exportar',
  help: 'Atalhos do workspace',
}
export default function WorkspaceDialog({
  mode,
  close,
  show,
  pages,
  all,
  page,
  parent,
  a,
  tools,
  dark,
  setDark,
  name,
  setName,
  font,
  setFont,
}: Props) {
  const [query, setQuery] = useState(''),
    [kind, setKind] = useState('page'),
    [matches, setMatches] = useState<string[] | null>(null),
    [history, setHistory] = useState<
      { id: number; at: string; author?: string }[]
    >([])
  useEffect(() => {
    let live = true
    if (mode === 'search') {
      const t = setTimeout(
        () =>
          api<string[]>('search?q=' + encodeURIComponent(query))
            .then((ids) => {
              if (live) setMatches(ids)
            })
            .catch(() => {}),
        75,
      )
      return () => {
        live = false
        clearTimeout(t)
      }
    }
    if (mode === 'history' && page)
      api('pages/' + page.id + '/history').then((v) => live && setHistory(v))
    return () => {
      live = false
    }
  }, [query, mode, page?.id])
  const list = pages.filter((p) =>
    query
      ? mode === 'search' && matches
        ? matches.includes(p.id)
        : p.title.toLowerCase().includes(query.toLowerCase())
      : true,
  )
  const meta = async (v: Page['meta']) => {
    if (page) await a.patch(page.id, { meta: v })
    close()
  }
  const open = (id: string) => {
    close()
    a.open(id)
  }
  const move = async (parent: string | null) => {
    if (page) await a.patch(page.id, { parent })
    close()
  }
  const row = (p: Page, run: () => void, extra?: React.ReactNode) => (
    <button key={p.id} className="result" onClick={run}>
      <PageIcon name={p.meta.icon} />
      <span>{p.title || 'Sem título'}</span>
      {extra || <ChevronRight size={14} />}
    </button>
  )
  return (
    <Dialog title={names[mode] || mode} close={close}>
      {['search', 'link', 'move'].includes(mode) && (
        <>
          <div className="searchBox">
            <Search size={18} />
            <input
              autoFocus
              placeholder="Pesquisar páginas…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && mode === 'search' && list[0])
                  open(list[0].id)
              }}
            />
          </div>
          <div className="results">
            {mode === 'search' &&
              query.startsWith('>') &&
              [
                ['new', 'Nova página'],
                ['settings', 'Configurações'],
                ['templates', 'Modelos'],
                ['trash', 'Lixeira'],
              ]
                .filter(([, label]) =>
                  label
                    .toLocaleLowerCase()
                    .includes(query.slice(1).trim().toLocaleLowerCase()),
                )
                .map(([key, label]) => (
                  <button
                    className="result"
                    key={key}
                    onClick={() => show(key)}
                  >
                    {label}
                  </button>
                ))}
            {mode === 'move' && (
              <button className="result" onClick={() => move(null)}>
                Raiz do workspace
              </button>
            )}
            {list
              .filter((p) => mode === 'search' || p.id !== page?.id)
              .map((p) =>
                row(p, () => {
                  if (mode === 'search') open(p.id)
                  else if (mode === 'move') void move(p.id)
                  else {
                    tools?.link(p)
                    close()
                  }
                }),
              )}
            {!list.length && !query.startsWith('>') && (
              <p>Nenhuma página encontrada.</p>
            )}
          </div>
        </>
      )}
      {mode === 'new' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            open(
              await a.create(
                parent,
                kind,
                String(new FormData(e.currentTarget).get('name')).trim() ||
                  'Sem título',
              ),
            )
          }}
        >
          <label>
            Nome da página
            <input name="name" autoFocus placeholder="Sem título" />
          </label>
          <div className="choices">
            {[
              ['page', 'Documento', FileText],
              ['database', 'Banco de dados', Table2],
            ].map(([key, label, Icon]: any) => (
              <button
                type="button"
                className={kind === key ? 'chosen' : ''}
                key={key}
                onClick={() => setKind(key)}
              >
                <Icon />
                {label}
              </button>
            ))}
          </div>
          <button className="action">Criar página</button>
        </form>
      )}
      {mode === 'trash' && (
        <>
          {all.filter((p) => p.trashed).length === 0 && (
            <p>A lixeira está vazia.</p>
          )}
          {all
            .filter((p) => p.trashed)
            .map((p) =>
              row(
                p,
                async () => {
                  await a.patch(p.id, {
                    trashed: 0,
                    ...(p.parent && !pages.some((x) => x.id === p.parent)
                      ? { parent: null }
                      : {}),
                  })
                  a.notice('Página restaurada')
                },
                <Undo2 size={15} />,
              ),
            )}
        </>
      )}
      {mode === 'settings' && (
        <>
          <label>
            Nome nos cursores compartilhados
            <input
              defaultValue={name}
              onBlur={(e) => setName(e.target.value.trim() || 'Pessoa local')}
            />
          </label>
          <label>
            Tema
            <select
              value={dark ? 'dark' : 'light'}
              onChange={(e) => setDark(e.target.value === 'dark')}
            >
              <option value="light">Claro</option>
              <option value="dark">Escuro</option>
            </select>
          </label>
          <label>
            Fonte do documento
            <select value={font} onChange={(e) => setFont(e.target.value)}>
              <option value="sans">Sem serifa</option>
              <option value="serif">Serifada</option>
              <option value="mono">Monoespaçada</option>
            </select>
          </label>
          <hr />
          <a className="result" href="/api/backup" download>
            <Download size={17} />
            Baixar backup completo
          </a>
          <small>
            Para restaurar um backup com o servidor parado, siga DEPLOYMENT.md.
          </small>
        </>
      )}
      {mode === 'templates' && (
        <>
          {pages
            .filter((p) => p.meta.template)
            .map((p) =>
              row(
                p,
                async () => {
                  const { id } = await api(
                    'pages/' + p.id + '/duplicate',
                    'POST',
                  )
                  await a.patch(id, { meta: { template: false } })
                  open(id)
                },
                <BookCopy size={16} />,
              ),
            )}
          {!pages.some((p) => p.meta.template) && (
            <p>
              Marque uma página como modelo pelo menu •••. Ela aparecerá aqui
              para criar cópias reutilizáveis.
            </p>
          )}
          <button className="result" onClick={() => show('new')}>
            <FilePlus2 size={17} /> Criar página em branco
          </button>
        </>
      )}
      {mode === 'icon' && (
        <>
          <div className="iconGrid">
            {[...iconNames, '🌿', '🗺️', '📚', '✏️', '🔭', '🎨', '💡', '🪴'].map(
              (s) => (
                <button key={s} onClick={() => meta({ icon: s })}>
                  <PageIcon name={s} size={25} />
                </button>
              ),
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void meta({
                icon: String(new FormData(e.currentTarget).get('icon')),
              })
            }}
          >
            <label>
              Emoji personalizado
              <input name="icon" required />
            </label>
            <button className="action">Aplicar</button>
          </form>
        </>
      )}
      {mode === 'cover' && (
        <>
          <div className="coverChoices">
            {['atlas', 'mountain', 'desert', 'night'].map((k) => (
              <button title={k} key={k} onClick={() => meta({ cover: k })}>
                <img src={coverUrl(k)} alt={k} />
              </button>
            ))}
          </div>
          <label className="result fileBtn">
            <Upload size={16} /> Enviar imagem
            <input
              type="file"
              accept="image/*"
              onChange={async (e) => {
                if (e.target.files?.[0])
                  await meta({ cover: await upload(e.target.files[0]) })
              }}
            />
          </label>
          <button className="result" onClick={() => meta({ cover: '' })}>
            <Trash2 size={16} />
            Remover capa
          </button>
        </>
      )}
      {mode === 'quick' &&
        page &&
        pages
          .filter((p) => p.id !== page.id)
          .map((p) => (
            <label className="check" key={p.id}>
              <input
                type="checkbox"
                checked={page.meta.quickLinks?.includes(p.id) || false}
                onChange={(e) =>
                  a.patch(page.id, {
                    meta: {
                      quickLinks: e.target.checked
                        ? [...(page.meta.quickLinks || []), p.id]
                        : page.meta.quickLinks?.filter((id) => id !== p.id),
                    },
                  })
                }
              />
              {p.title}
            </label>
          ))}
      {mode === 'history' && (
        <>
          {!history.length && (
            <p>
              As versões aparecem após as primeiras alterações no documento.
            </p>
          )}
          {history.map((r) => (
            <button
              className="result"
              key={r.id}
              onClick={async () => {
                const { id } = await api(
                  'pages/' + page!.id + '/history/' + r.id,
                  'POST',
                )
                await a.refresh()
                open(id)
              }}
            >
              <Undo2 size={16} />
              {new Date(r.at).toLocaleString('pt-BR')} · {r.author || 'Local'} ·
              Recuperar cópia
            </button>
          ))}
        </>
      )}
      {mode === 'export' && (
        <>
          {['md', 'html', 'json'].map((ext) => (
            <button
              disabled={!tools}
              key={ext}
              className="result"
              onClick={() => tools?.export(ext)}
            >
              <Download size={17} />
              Exportar documento · {ext.toUpperCase()}
            </button>
          ))}
          {!page?.meta.locked && (
            <label className="fileBtn result">
              <Upload size={17} /> Importar Markdown, JSON ou ZIP do Notion
              <input
                disabled={!tools}
                type="file"
                accept=".md,.markdown,.json,.zip"
                onChange={async (e) => {
                  if (e.target.files?.[0]) {
                    await tools?.import(e.target.files[0])
                    a.notice('Importação concluída')
                    close()
                  }
                }}
              />
            </label>
          )}
          <a className="result" href="/api/backup" download>
            <Download size={17} />
            Backup do workspace
          </a>
        </>
      )}
      {mode === 'help' && (
        <div className="shortcuts">
          {[
            ['Buscar páginas', 'Ctrl K'],
            ['Recolher barra lateral', 'Ctrl \\'],
            ['Menu de blocos', '/'],
            ['Mencionar página', '@'],
            ['Comandos na busca', '>'],
            ['Mover bloco', 'Alt ↑ / ↓'],
            ['Desfazer', 'Ctrl Z'],
            ['Refazer', 'Ctrl Shift Z'],
            ['Buscar no documento', 'Ctrl F'],
          ].map(([s, k]) => (
            <div key={s}>
              {s}
              <kbd>{k}</kbd>
            </div>
          ))}
        </div>
      )}
    </Dialog>
  )
}
