import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import {
  Bookmark,
  CheckCheck,
  ChevronRight,
  Copy,
  Download,
  Expand,
  FilePlus,
  FolderInput,
  History,
  ImagePlus,
  Link2,
  Lock,
  MoreHorizontal,
  PanelLeftOpen,
  Pencil,
  Plus,
  Share2,
  Star,
  Trash2,
  Unlock,
  LayoutGrid,
  SlidersHorizontal,
  SquareArrowOutUpRight,
  ArrowUp,
  ArrowDown,
} from 'lucide-react'
import Discussion from './Discussion'
import Sidebar from './Sidebar'
import Database, { Cell } from './Database'
import WorkspaceDialog from './WorkspaceDialog'
import type { EditorTools } from './Editor'
import { PageIcon } from './Icons'
import { Inline, Tool, Dialog } from './ui'
import {
  activePages,
  api,
  coverUrl,
  type State,
  type Page,
  type Actions,
} from './model'
const Editor = lazy(() => import('./Editor'))
function pref(key: string, initial: string) {
  return localStorage.getItem('atlas-' + key) ?? initial
}
export default function App() {
  const [state, setState] = useState<State>({ pages: [], epoch: '' }),
    [id, setId] = useState(location.hash.slice(1) || 'home'),
    [mode, setMode] = useState(''),
    [parent, setParent] = useState<string>(),
    [menu, setMenu] = useState(false),
    [share, setShare] = useState(false)
  const [sidebar, setSidebar] = useState(innerWidth > 760),
    [width, setWidth] = useState(Number(pref('width', '240'))),
    [toast, setToast] = useState(''),
    [error, setError] = useState(''),
    [status, setStatus] = useState('Conectando…')
  const [dark, darkSet] = useState(pref('theme', 'light') === 'dark'),
    [name, nameSet] = useState(pref('name', 'Pessoa local')),
    [font, fontSet] = useState(pref('font', 'sans'))
  const reader = state.user?.role === 'reader'
  useEffect(() => {
    if (!state.epoch || state.shared || !('serviceWorker' in navigator)) return
    let active = true
    async function enableOffline() {
      const response = await fetch('/offline-version.json')
      if (
        !response.ok ||
        !response.headers.get('content-type')?.includes('json')
      )
        return
      const { version } = await response.json()
      if (!active) return
      await navigator.serviceWorker.register(
        '/local-worker.js?version=' + version,
      )
      await navigator.serviceWorker.ready
      const cacheState = () => {
        if (active) void fetch('/api/state').catch(() => {})
      }
      if (navigator.serviceWorker.controller) cacheState()
      else
        navigator.serviceWorker.addEventListener(
          'controllerchange',
          cacheState,
          { once: true },
        )
    }
    void enableOffline().catch(() => {})
    return () => {
      active = false
    }
  }, [state.epoch, state.shared])
  const tools = useRef<EditorTools | null>(null),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    seq = useRef(0),
    scroll = useRef<HTMLElement>(null),
    menuRef = useRef<HTMLDivElement>(null)
  const notice = useCallback((s: string) => {
    setToast(s)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(''), 4000)
  }, [])
  const refresh = useCallback(async () => {
    const n = ++seq.current
    const next = await api<State>('state')
    if (n === seq.current) {
      setState(next)
      setError('')
    }
  }, [])
  useEffect(() => {
    refresh().catch((e) => setError(e.message))
    const events = new EventSource('/api/events')
    events.onopen = events.onmessage = () => refresh().catch(() => {})
    return () => events.close()
  }, [refresh])
  useEffect(() => {
    const change = () => setId(location.hash.slice(1) || 'home')
    const fail = (e: PromiseRejectionEvent) =>
      notice(e.reason?.message || 'A operação falhou.')
    window.addEventListener('hashchange', change)
    window.addEventListener('unhandledrejection', fail)
    return () => {
      window.removeEventListener('hashchange', change)
      window.removeEventListener('unhandledrejection', fail)
    }
  }, [])
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setMode((m) => (m === 'search' ? '' : 'search'))
      }
      if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault()
        setSidebar((v) => !v)
      }
      if (e.key === 'Escape') setMenu(false)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  useEffect(() => {
    if (!menu) return
    const dismiss = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [menu])
  const pages = activePages(state.pages),
    page = pages.find((p) => p.id === id) || pages[0]
  const open = (target: string) => {
    if (!target) return
    location.hash = target
    setId(target)
    setMode('')
    setMenu(false)
    if (innerWidth < 761) setSidebar(false)
  }
  const patch = async (id: string, data: Partial<Page>) => {
    const before = state.pages.find((p) => p.id === id)?.meta
    const expected = Object.fromEntries(
      (['fields', 'views'] as const)
        .filter((k) => data.meta?.[k])
        .map((k) => [k, before?.[k]]),
    )
    await api('pages/' + id, 'PATCH', { ...data, expected })
    await refresh()
  }
  const a: Actions = {
    open,
    patch,
    notice,
    refresh,
    async create(parent = null, kind = 'page', title = 'Sem título') {
      const r = await api('pages', 'POST', { parent, kind, title })
      await refresh()
      return r.id
    },
  }
  const newPage = (parent?: string) => {
    setParent(parent)
    setMode('new')
    setMenu(false)
  }
  function show(s: string) {
    setMenu(false)
    setMode(s)
  }
  useEffect(() => {
    scroll.current?.scrollTo(0, 0)
    setStatus('Conectando…')
    document.title = (page?.title || 'Workspace') + ' · Atlas'
  }, [page?.id])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])
  const resize = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    const el = e.currentTarget as HTMLElement
    const move = (ev: PointerEvent) => {
      const next = Math.min(420, Math.max(190, ev.clientX))
      setWidth(next)
      localStorage.setItem('atlas-width', String(next))
    }
    const end = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', end)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', end)
  }
  const chain: Page[] = []
  let par = page?.parent
  while (par) {
    const p = pages.find((x) => x.id === par)
    if (!p) break
    chain.unshift(p)
    par = p.parent
  }
  const pinned =
      page?.meta.quickLinks?.flatMap((id) =>
        pages.filter((p) => p.id === id),
      ) || [],
    db = pages.find(
      (p) => p.id === page?.meta.linkedDb && p.kind === 'database',
    ),
    parentDb = chain.at(-1)
  const item = (Icon: typeof Plus, label: string, run: () => void) => (
    <button
      onClick={() => {
        setMenu(false)
        run()
      }}
    >
      <Icon size={16} />
      {label}
    </button>
  )
  const reorder = async (delta: number) => {
    const siblings = pages.filter((p) => p.parent === page.parent),
      idx = siblings.indexOf(page),
      other = siblings[idx + delta]
    if (other) {
      await api('pages/' + page.id + '/order', 'POST', { other: other.id })
      await refresh()
    }
  }
  const copyLink = async () => {
    await navigator.clipboard.writeText(location.origin + '/#' + page.id)
    notice('Link copiado')
    setShare(false)
  }
  return (
    <div
      className="app"
      style={
        {
          '--sidebar-width': sidebar ? width + 'px' : '0px',
        } as React.CSSProperties
      }
    >
      {sidebar && (
        <>
          <div className="mobileShade" onClick={() => setSidebar(false)} />
          <aside>
            <Sidebar
              pages={pages}
              current={page?.id}
              a={a}
              show={show}
              collapse={() => setSidebar(false)}
              newPage={newPage}
            />
            <div className="resize" onPointerDown={resize} />
          </aside>
        </>
      )}
      <main>
        <header className="top">
          <div className="crumbs">
            {!sidebar && (
              <Tool
                label="Abrir barra lateral"
                onClick={() => setSidebar(true)}
              >
                <PanelLeftOpen size={18} />
              </Tool>
            )}
            <button onClick={() => show('search')}>
              <LayoutGrid size={14} />
              Workspace
            </button>
            {chain.map((p) => (
              <span key={p.id}>
                <ChevronRight size={12} />
                <button onClick={() => open(p.id)}>{p.title}</button>
              </span>
            ))}
            <ChevronRight size={12} />
            <span className="currentCrumb">
              <PageIcon name={page?.meta.icon} size={15} />
              {page?.title || 'Atlas'}
            </span>
          </div>
          {page && (
            <div className="topActions">
              <span className="saveState">
                <CheckCheck size={15} />
                {status}
              </span>
              <Tool
                label="Discussão e referências"
                onClick={() => show('discussion')}
              >
                <Bookmark size={16} />
              </Tool>
              {state.shared && (
                <button
                  onClick={async () => {
                    await api('logout', 'POST')
                    location.reload()
                  }}
                >
                  Sair
                </button>
              )}
              <button className="share" onClick={() => setShare(true)}>
                <Share2 size={14} />
                Compartilhar
              </button>
              <Tool
                label={
                  page.meta.favorite
                    ? 'Remover dos favoritos'
                    : 'Adicionar aos favoritos'
                }
                onClick={() =>
                  patch(page.id, { meta: { favorite: !page.meta.favorite } })
                }
              >
                <Star size={18} className={page.meta.favorite ? 'gold' : ''} />
              </Tool>
              <div className="menuAnchor" ref={menuRef}>
                <Tool label="Menu da página" onClick={() => setMenu(!menu)}>
                  <MoreHorizontal size={20} />
                </Tool>
                {menu && (
                  <div className="popup">
                    {item(FilePlus, 'Nova subpágina', () => newPage(page.id))}
                    {item(Copy, 'Duplicar página', async () => {
                      const r = await api(
                        'pages/' + page.id + '/duplicate',
                        'POST',
                      )
                      await refresh()
                      open(r.id)
                    })}
                    {item(FolderInput, 'Mover para…', () => show('move'))}
                    {item(ArrowUp, 'Mover acima', () => reorder(-1))}
                    {item(ArrowDown, 'Mover abaixo', () => reorder(1))}
                    <hr />
                    {item(ImagePlus, 'Alterar capa', () => show('cover'))}
                    {item(Pencil, 'Alterar ícone', () => show('icon'))}
                    {item(Expand, 'Alternar largura completa', () =>
                      patch(page.id, { meta: { wide: !page.meta.wide } }),
                    )}
                    {item(
                      page.meta.locked ? Unlock : Lock,
                      page.meta.locked
                        ? 'Desbloquear edição'
                        : 'Bloquear edição do texto',
                      () =>
                        patch(page.id, { meta: { locked: !page.meta.locked } }),
                    )}
                    {item(
                      Bookmark,
                      page.meta.template
                        ? 'Remover dos modelos'
                        : 'Salvar como modelo',
                      () =>
                        patch(page.id, {
                          meta: { template: !page.meta.template },
                        }),
                    )}
                    {!page.meta.locked &&
                      item(Link2, 'Inserir link interno', () => show('link'))}
                    {item(History, 'Histórico', () => show('history'))}
                    {item(Download, 'Importar e exportar', () =>
                      show('export'),
                    )}
                    <hr />
                    {item(Trash2, 'Mover para lixeira', () =>
                      patch(page.id, { trashed: 1 }),
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </header>
        <section className="scroller" ref={scroll}>
          {page ? (
            <div
              key={page.id}
              className={
                'document ' + (page.meta.wide ? 'wide ' : '') + 'font-' + font
              }
            >
              {coverUrl(page.meta.cover) && (
                <div
                  className="hero"
                  style={{
                    backgroundImage: 'url(' + coverUrl(page.meta.cover) + ')',
                  }}
                >
                  <button onClick={() => show('cover')}>
                    <ImagePlus size={14} />
                    Alterar capa
                  </button>
                </div>
              )}
              <div className={'paper ' + (page.meta.cover ? 'hasCover' : '')}>
                <button
                  className={
                    'docIcon ' +
                    (page.meta.icon === 'compass' ? 'compassTile' : '')
                  }
                  title="Alterar ícone da página"
                  onClick={() => show('icon')}
                >
                  <PageIcon name={page.meta.icon} size={36} />
                </button>
                <h1>
                  <Inline
                    label="Título da página"
                    value={page.title}
                    disabled={reader || page.meta.locked}
                    save={(title) =>
                      patch(page.id, { title: title.trim() || 'Sem título' })
                    }
                  />
                </h1>
                <Inline
                  className="description"
                  label="Descrição da página"
                  value={page.meta.description || ''}
                  disabled={reader || page.meta.locked}
                  placeholder="Adicionar uma descrição…"
                  save={(description) =>
                    patch(page.id, { meta: { description } })
                  }
                />
                {page.meta.quickLinks && (
                  <section className="quickLinks">
                    <div className="sectionTitle">
                      <h2>
                        <span className="sectionIcon">
                          <SquareArrowOutUpRight size={17} />
                        </span>
                        Acesso rápido
                      </h2>
                      <Tool
                        label="Editar acesso rápido"
                        onClick={() => show('quick')}
                      >
                        <SlidersHorizontal size={15} />
                      </Tool>
                    </div>
                    <div className="cards">
                      {pinned.map((p) => (
                        <button
                          className="card"
                          key={p.id}
                          onClick={() => open(p.id)}
                        >
                          {coverUrl(p.meta.cover) && (
                            <img src={coverUrl(p.meta.cover)} alt="" />
                          )}
                          <div className="cardBody">
                            <strong>
                              <PageIcon name={p.meta.icon} size={17} />
                              {p.title}
                            </strong>
                            <span>{p.meta.description || 'Abrir página'}</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
                {db && (
                  <Database key={db.id} db={db} pages={pages} a={a} embedded />
                )}
                {parentDb?.kind === 'database' && (
                  <div className="properties">
                    {parentDb.meta.fields?.map((f) => (
                      <div key={f.id}>
                        <small>{f.name}</small>
                        <Cell p={page} f={f} pages={pages} a={a} />
                      </div>
                    ))}
                  </div>
                )}
                {page.meta.intro && (
                  <Inline
                    className="intro"
                    value={page.meta.intro}
                    label="Introdução"
                    save={(intro) => patch(page.id, { meta: { intro } })}
                    disabled={reader || page.meta.locked}
                  />
                )}
                {page.kind === 'database' ? (
                  <Database db={page} pages={pages} a={a} />
                ) : (
                  pages.some((p) => p.parent === page.id) && (
                    <div className="children">
                      {pages
                        .filter((p) => p.parent === page.id)
                        .map((p) => (
                          <button
                            className="result"
                            key={p.id}
                            onClick={() => open(p.id)}
                          >
                            <PageIcon name={p.meta.icon} />
                            {p.title}
                          </button>
                        ))}
                    </div>
                  )
                )}
                <div className="editorWrap">
                  <Suspense fallback={<small>Carregando editor…</small>}>
                    <Editor
                      pages={pages}
                      key={state.epoch + page.id}
                      epoch={state.epoch}
                      page={
                        reader
                          ? { ...page, meta: { ...page.meta, locked: true } }
                          : page
                      }
                      name={state.shared ? state.user!.name : name}
                      tools={tools}
                      dark={dark}
                      status={setStatus}
                    />
                  </Suspense>
                </div>
              </div>
            </div>
          ) : (
            <div className="empty">
              <h2>
                {error ||
                  (!state.epoch
                    ? 'Abrindo workspace…'
                    : 'Seu workspace está vazio')}
              </h2>
              <button
                className="action"
                onClick={() => (state.epoch ? newPage() : refresh())}
              >
                {state.epoch ? 'Criar página' : 'Tentar novamente'}
              </button>
            </div>
          )}
        </section>
      </main>
      <button
        className="help"
        title="Ajuda e atalhos"
        onClick={() => show('help')}
      >
        ?
      </button>
      {mode === 'discussion' && page && (
        <Discussion
          page={page}
          pages={pages}
          open={open}
          close={() => setMode('')}
          reader={reader}
        />
      )}
      {mode && mode !== 'discussion' && (
        <WorkspaceDialog
          key={mode}
          {...{ mode, pages, page, parent, a, dark, name, font, show }}
          all={state.pages}
          tools={tools.current}
          close={() => setMode('')}
          setDark={(v) => {
            darkSet(v)
            localStorage.setItem('atlas-theme', v ? 'dark' : 'light')
          }}
          setFont={(v) => {
            fontSet(v)
            localStorage.setItem('atlas-font', v)
          }}
          setName={(v) => {
            nameSet(v)
            localStorage.setItem('atlas-name', v)
          }}
        />
      )}
      {share && (
        <Dialog title="Compartilhar página" close={() => setShare(false)}>
          <p>
            Este link abre a página em sessões com acesso ao mesmo servidor
            Atlas.
          </p>
          <input readOnly value={location.origin + '/#' + page.id} />
          <button className="action" onClick={copyLink}>
            <Copy size={16} />
            Copiar link
          </button>
        </Dialog>
      )}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </div>
  )
}
