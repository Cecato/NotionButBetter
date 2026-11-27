import { useState } from 'react'
import {
  Search,
  House,
  SquarePen,
  ChevronRight,
  ChevronsUpDown,
  Plus,
  LayoutTemplate,
  Settings2,
  Trash2,
  PanelLeftClose,
  HardDrive,
  ChevronDown,
} from 'lucide-react'
import { PageIcon } from './Icons'
import { Tool } from './ui'
import type { Page, Actions } from './model'
type Props = {
  pages: Page[]
  current: string
  a: Actions
  show: (s: string) => void
  collapse: () => void
  newPage: (parent?: string) => void
}
export default function Sidebar({
  pages,
  current,
  a,
  show,
  collapse,
  newPage,
}: Props) {
  const [expanded, setExpanded] = useState<string[]>([])
  const favorites = pages.filter((p) => p.meta.favorite)
  const render = (p: Page, depth = 0, tree = true): React.ReactNode => {
    const children = pages.filter((c) => c.parent === p.id),
      on = expanded.includes(p.id)
    return (
      <div key={p.id}>
        <div
          className={'sideRow ' + (p.id === current ? 'current' : '')}
          style={{ paddingLeft: 12 + depth * 13 }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            const id = e.dataTransfer.getData('application/atlas-page')
            if (id && id !== p.id) void a.patch(id, { parent: p.id })
          }}
        >
          {tree && (
            <button
              className="twisty"
              aria-label={'Expandir ' + p.title}
              onClick={() =>
                setExpanded(
                  on ? expanded.filter((x) => x !== p.id) : [...expanded, p.id],
                )
              }
            >
              {on ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            </button>
          )}
          <button
            draggable
            onDragStart={(e) =>
              e.dataTransfer.setData('application/atlas-page', p.id)
            }
            className="pageLink"
            onClick={() => a.open(p.id)}
          >
            <PageIcon name={p.meta.icon} />
            <span>{p.title || 'Sem título'}</span>
          </button>
          <button
            className="sideAdd"
            title="Criar subpágina"
            onClick={() => newPage(p.id)}
          >
            <Plus size={14} />
          </button>
        </div>
        {tree && on && children.map((c) => render(c, depth + 1))}
      </div>
    )
  }
  return (
    <>
      <div className="brand">
        <button onClick={() => show('settings')}>
          <img src="/atlas.svg" alt="" />
          <b>Atlas Studio</b>
          <ChevronsUpDown size={13} />
        </button>
        <Tool label="Recolher barra lateral" onClick={collapse}>
          <PanelLeftClose size={17} />
        </Tool>
      </div>
      <div className="sideScroll">
        <nav>
          <button onClick={() => show('search')}>
            <Search />
            Buscar<kbd>Ctrl K</kbd>
          </button>
          <button
            onClick={() =>
              a.open(pages.find((p) => p.id === 'home')?.id || pages[0]?.id)
            }
          >
            <House />
            Início
          </button>
          <button onClick={() => newPage()}>
            <SquarePen />
            Nova página
          </button>
        </nav>
        <section>
          <h4>Favoritos</h4>
          {favorites.map((p) => render(p, 0, false))}
        </section>
        <section>
          <h4>
            Workspace{' '}
            <button
              aria-label="Adicionar página ao workspace"
              onClick={() => newPage()}
            >
              <Plus size={14} />
            </button>
          </h4>
          {pages.filter((p) => !p.parent).map((p) => render(p))}
        </section>
        <div className="sideUtilities">
          <nav>
            <button onClick={() => show('templates')}>
              <LayoutTemplate />
              Modelos
            </button>
            <button onClick={() => show('settings')}>
              <Settings2 />
              Configurações
            </button>
            <button onClick={() => show('trash')}>
              <Trash2 />
              Lixeira
            </button>
          </nav>
        </div>
      </div>
      <div className="sideFoot">
        <span className="disk">
          <HardDrive size={18} />
        </span>
        <div>
          <strong>Workspace local</strong>
          <small>
            <i /> Neste dispositivo
          </small>
        </div>
      </div>
    </>
  )
}
