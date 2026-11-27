import Timeline from './Timeline'
import { fieldValue } from './computed'
import { useState } from 'react'
import {
  Table2,
  Columns3,
  LayoutGrid,
  List,
  CalendarDays,
  ChartGantt,
  Plus,
  SlidersHorizontal,
  ListFilter,
  ArrowUpDown,
  Type,
  CircleDot,
  Tag,
  Calendar,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import type { Actions, Field, Page, View } from './model'
import { coverUrl, upload } from './model'
import { PageIcon } from './Icons'
import { Dialog, Tool } from './ui'
const layouts = {
  table: Table2,
  board: Columns3,
  gallery: LayoutGrid,
  list: List,
  calendar: CalendarDays,
  timeline: ChartGantt,
}
const layoutNames: Record<string, string> = {
  table: 'Tabela',
  board: 'Quadro',
  gallery: 'Galeria',
  list: 'Lista',
  calendar: 'Calendário',
  timeline: 'Linha do tempo',
}
const fieldTypes: Record<string, string> = {
  text: 'Texto',
  number: 'Número',
  select: 'Seleção',
  multi: 'Seleção múltipla',
  status: 'Status',
  date: 'Data',
  checkbox: 'Checkbox',
  url: 'URL',
  email: 'E-mail',
  person: 'Pessoa (texto)',
  file: 'Arquivo',
  formula: 'Fórmula aritmética',
  rollup: 'Rollup de registros relacionados',
  relation: 'Página relacionada',
  created: 'Criado em',
  updated: 'Última edição',
  id: 'Identificador',
}
const fmtDate = (v: string) =>
  v
    ? new Date(v.slice(0, 10) + 'T12:00:00').toLocaleDateString('pt-BR', {
        day: 'numeric',
        month: 'short',
      })
    : '—'
function TagValue({ value, field }: { value: string; field: Field }) {
  const index = field.options?.indexOf(value) ?? 0
  return (
    <span
      className={'tag c' + ((index + (field.type === 'status' ? 0 : 3)) % 6)}
    >
      {field.type === 'status' && <i />}
      {value || '—'}
    </span>
  )
}
export function Cell({
  p,
  f,
  pages,
  a,
}: {
  p: Page
  f: Field
  pages: Page[]
  a: Actions
}) {
  const [editing, setEditing] = useState(false),
    v = fieldValue(p, f, pages)
  const save = (s: string) => {
    setEditing(false)
    if (s !== v) void a.patch(p.id, { meta: { values: { [f.id]: s } } })
  }
  if (['created', 'updated', 'id', 'formula', 'rollup'].includes(f.type))
    return <span>{v}</span>
  if (f.type === 'checkbox')
    return (
      <input
        aria-label={f.name}
        type="checkbox"
        checked={v === 'true'}
        onChange={(e) => save(String(e.target.checked))}
      />
    )
  if (f.type === 'file')
    return (
      <div>
        {v && (
          <a href={v} download>
            Arquivo
          </a>
        )}
        <label className="fileBtn">
          Anexar
          <input
            type="file"
            onChange={async (e) => {
              if (e.target.files?.[0]) save(await upload(e.target.files[0]))
            }}
          />
        </label>
      </div>
    )
  if (editing) {
    if (['select', 'status', 'relation', 'multi'].includes(f.type)) {
      const opts =
        f.type === 'relation'
          ? pages.map((x) => [x.id, x.title])
          : (f.options || []).map((s) => [s, s])
      return (
        <select
          aria-label={f.name}
          autoFocus
          multiple={f.type === 'multi'}
          defaultValue={f.type === 'multi' ? v.split(', ') : v}
          onChange={(e) => {
            if (f.type !== 'multi') save(e.target.value)
          }}
          onBlur={(e) =>
            f.type === 'multi'
              ? save(
                  Array.from(e.target.selectedOptions, (x) => x.value).join(
                    ', ',
                  ),
                )
              : setEditing(false)
          }
        >
          <option value="">Vazio</option>
          {opts.map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      )
    }
    return (
      <input
        autoFocus
        aria-label={f.name}
        type={
          ['date', 'email', 'url', 'number'].includes(f.type) ? f.type : 'text'
        }
        defaultValue={v}
        onBlur={(e) => save(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') setEditing(false)
        }}
      />
    )
  }
  return (
    <button
      className="cellButton"
      title={'Editar ' + f.name}
      onClick={() => setEditing(true)}
    >
      {v && ['select', 'status'].includes(f.type) ? (
        <TagValue field={f} value={v} />
      ) : f.type === 'date' ? (
        fmtDate(v)
      ) : f.type === 'relation' ? (
        pages.find((p) => p.id === v)?.title || '—'
      ) : (
        v || '—'
      )}
    </button>
  )
}
export default function Database({
  db,
  pages,
  a,
  embedded = false,
}: {
  db: Page
  pages: Page[]
  a: Actions
  embedded?: boolean
}) {
  const fields = db.meta.fields || [],
    views = db.meta.views || [],
    [vid, setVid] = useState(views[0]?.id),
    view = views.find((x) => x.id === vid) || views[0]
  const [dialog, setDialog] = useState(''),
    [type, setType] = useState('text'),
    [cursor, setCursor] = useState(new Date())
  const [source, setSource] = useState(''),
    [op, setOp] = useState('count')
  const sourceDb = pages.find((p) => p.id === source),
    numbers = fields.filter((f) => f.type === 'number')
  const get = (p: Page, f: Field) => fieldValue(p, f, pages)
  if (!view) return null
  const close = () => setDialog(''),
    changeViews = (list: View[]) => a.patch(db.id, { meta: { views: list } }),
    change = (patch: Partial<View>) =>
      changeViews(views.map((x) => (x.id === view.id ? { ...x, ...patch } : x)))
  const visible = fields.filter((f) => !view.hidden?.includes(f.id)),
    group =
      fields.find((f) => f.id === view.group) ||
      fields.find((f) => f.type === 'status') ||
      fields[0],
    dateField = fields.find((f) => f.type === 'date')
  const rows = pages.filter(
    (p) =>
      p.parent === db.id &&
      [p.title, ...Object.values(p.meta.values || {})]
        .join(' ')
        .toLocaleLowerCase()
        .includes((view.filter || '').toLocaleLowerCase()),
  )
  if (view.sort) {
    const field = fields.find((f) => f.id === view.sort)
    rows.sort((a, b) =>
      (field ? get(a, field) : a.title).localeCompare(
        field ? get(b, field) : b.title,
        'pt',
        { numeric: true },
      ),
    )
  }
  const title = (p: Page) => (
    <button className="recordTitle" onClick={() => a.open(p.id)}>
      <PageIcon name={p.meta.icon} size={16} />
      {p.title || 'Sem título'}
    </button>
  )
  const add = () => setDialog('record')
  const groups = group
    ? [
        ...new Set([
          ...(group.options || []),
          ...rows.map((p) => get(p, group)),
        ]),
      ]
    : ['']
  const viewDate = (p: Page) => (dateField ? get(p, dateField) : '')
  return (
    <section className="database">
      {embedded && (
        <div className="sectionTitle">
          <h2>
            <LayersIcon />
            {db.title}
          </h2>
          <button className="quiet" onClick={() => a.open(db.id)}>
            Abrir base <ArrowUpRight size={14} />
          </button>
        </div>
      )}
      <div className="dbToolbar">
        <div className="tabs">
          {views.map((v) => {
            const Icon = layouts[v.type as keyof typeof layouts] || Table2
            return (
              <button
                className={view.id === v.id ? 'active' : ''}
                key={v.id}
                onClick={() => setVid(v.id)}
              >
                <Icon size={15} />
                {v.name}
              </button>
            )
          })}
          <Tool
            label="Adicionar visualização"
            onClick={() => setDialog('view')}
          >
            <Plus size={15} />
          </Tool>
        </div>
        <div className="dbTools">
          <Tool
            label="Filtrar registros"
            active={!!view.filter}
            onClick={() => setDialog('filter')}
          >
            <ListFilter size={17} />
          </Tool>
          <Tool
            label="Ordenar registros"
            active={!!view.sort}
            onClick={() => setDialog('sort')}
          >
            <ArrowUpDown size={15} />
          </Tool>
          <Tool
            label="Propriedades da base"
            onClick={() => setDialog('properties')}
          >
            <SlidersHorizontal size={15} />
          </Tool>
          <button className="newBtn" onClick={add}>
            <Plus size={14} />
            Novo
          </button>
        </div>
      </div>
      {view.type === 'table' ? (
        <div className="tableScroll">
          <table>
            <thead>
              <tr>
                <th>
                  <Type /> Nome
                </th>
                {visible.map((f) => (
                  <th key={f.id}>
                    {f.type === 'status' ? (
                      <CircleDot />
                    ) : f.type === 'select' ? (
                      <Tag />
                    ) : f.type === 'date' ? (
                      <Calendar />
                    ) : (
                      <Type />
                    )}{' '}
                    {f.name}
                  </th>
                ))}
                <th>
                  <Tool
                    label="Criar propriedade"
                    onClick={() => setDialog('field')}
                  >
                    <Plus size={14} />
                  </Tool>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td>{title(p)}</td>
                  {visible.map((f) => (
                    <td key={f.id}>
                      <Cell {...{ p, f, pages, a }} />
                    </td>
                  ))}
                  <td />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : view.type === 'board' ? (
        <div className="board">
          {groups.map((key) => (
            <div
              key={key}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const id = e.dataTransfer.getData('atlas/record')
                if (group && rows.some((p) => p.id === id))
                  void a.patch(id, { meta: { values: { [group.id]: key } } })
              }}
            >
              <h4>{key || 'Sem grupo'}</h4>
              {rows
                .filter((p) => !group || get(p, group) === key)
                .map((p) => (
                  <div
                    draggable
                    onDragStart={(e) =>
                      e.dataTransfer.setData('atlas/record', p.id)
                    }
                    key={p.id}
                  >
                    {title(p)}
                  </div>
                ))}
            </div>
          ))}
        </div>
      ) : view.type === 'timeline' ? (
        <Timeline rows={rows} fields={fields} open={a.open} />
      ) : view.type === 'calendar' ? (
        <>
          <div className="monthNav">
            <Tool
              label="Mês anterior"
              onClick={() =>
                setCursor(
                  new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1),
                )
              }
            >
              <ChevronLeft />
            </Tool>
            {cursor.toLocaleDateString('pt-BR', {
              month: 'long',
              year: 'numeric',
            })}
            <Tool
              label="Próximo mês"
              onClick={() =>
                setCursor(
                  new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1),
                )
              }
            >
              <ChevronRight />
            </Tool>
          </div>
          <div className="cal">
            {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((s) => (
              <b key={s}>{s}</b>
            ))}
            {Array.from(
              {
                length: new Date(
                  cursor.getFullYear(),
                  cursor.getMonth(),
                  1,
                ).getDay(),
              },
              (_, i) => (
                <div key={'blank' + i} />
              ),
            )}
            {Array.from(
              {
                length: new Date(
                  cursor.getFullYear(),
                  cursor.getMonth() + 1,
                  0,
                ).getDate(),
              },
              (_, i) => (
                <div key={i}>
                  {i + 1}
                  {rows
                    .filter(
                      (p) =>
                        viewDate(p) ===
                        [
                          cursor.getFullYear(),
                          String(cursor.getMonth() + 1).padStart(2, '0'),
                          String(i + 1).padStart(2, '0'),
                        ].join('-'),
                    )
                    .map((p) => (
                      <div key={p.id}>{title(p)}</div>
                    ))}
                </div>
              ),
            )}
          </div>
        </>
      ) : (
        <div className={'recordLayout ' + view.type}>
          {(view.type === 'timeline'
            ? [...rows].sort((a, b) => viewDate(a).localeCompare(viewDate(b)))
            : rows
          ).map((p) => (
            <article key={p.id}>
              {view.type === 'gallery' && coverUrl(p.meta.cover) && (
                <img src={coverUrl(p.meta.cover)} alt="" />
              )}
              {view.type === 'timeline' && (
                <small>{viewDate(p) || 'Sem data'}</small>
              )}
              {title(p)}
              {visible.slice(0, view.type === 'gallery' ? 3 : 1).map((f) => (
                <Cell key={f.id} {...{ p, f, pages, a }} />
              ))}
            </article>
          ))}
        </div>
      )}
      <button className="addRow" onClick={add}>
        <Plus size={15} /> Novo registro
      </button>
      {dialog && (
        <Dialog
          title={
            {
              view: 'Nova visualização',
              field: 'Nova propriedade',
              record: 'Novo registro',
              properties: 'Propriedades da base',
              sort: 'Ordenação',
              filter: 'Filtrar registros',
            }[dialog] || ''
          }
          close={close}
        >
          {dialog === 'properties' ? (
            <>
              <h4>Propriedades visíveis</h4>
              {fields.map((f) => (
                <label className="check" key={f.id}>
                  <input
                    type="checkbox"
                    checked={!view.hidden?.includes(f.id)}
                    onChange={(e) =>
                      change({
                        hidden: e.target.checked
                          ? view.hidden?.filter((k) => k !== f.id)
                          : [...(view.hidden || []), f.id],
                      })
                    }
                  />
                  {f.name}
                </label>
              ))}
              <label>
                Agrupar quadro por
                <select
                  value={group?.id || ''}
                  onChange={(e) => change({ group: e.target.value })}
                >
                  {fields.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>
              <button className="action" onClick={() => setDialog('field')}>
                Adicionar propriedade
              </button>
            </>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                const data = new FormData(e.currentTarget),
                  name = String(data.get('name') || '').trim(),
                  kind = String(data.get('kind') || '')
                if (dialog === 'record') {
                  await a.create(db.id, 'page', name)
                }
                if (dialog === 'view') {
                  const id = crypto.randomUUID()
                  await changeViews([
                    ...views,
                    { id, name: name || layoutNames[kind], type: kind },
                  ])
                  setVid(id)
                }
                if (dialog === 'field') {
                  const field = {
                    id: crypto.randomUUID(),
                    name,
                    type,
                    ...Object.fromEntries(
                      [
                        'left',
                        'right',
                        'operator',
                        'source',
                        'relation',
                        'amount',
                      ].map((k) => [k, String(data.get(k) || '')]),
                    ),
                    options: String(data.get('options') || '')
                      .split(',')
                      .map((x) => x.trim())
                      .filter(Boolean),
                  }
                  await a.patch(db.id, { meta: { fields: [...fields, field] } })
                }
                if (dialog === 'filter') await change({ filter: name })
                if (dialog === 'sort') await change({ sort: kind })
                close()
              }}
            >
              {dialog !== 'sort' && (
                <label>
                  {dialog === 'filter' ? 'Texto contido no registro' : 'Nome'}
                  <input
                    autoFocus
                    name="name"
                    required={!['view', 'filter'].includes(dialog)}
                    defaultValue={dialog === 'filter' ? view.filter : ''}
                  />
                </label>
              )}
              {dialog === 'view' && (
                <label>
                  Layout
                  <select name="kind">
                    {Object.entries(layoutNames).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {dialog === 'field' && (
                <>
                  <label>
                    Tipo
                    <select
                      value={type}
                      onChange={(e) => setType(e.target.value)}
                    >
                      {Object.entries(fieldTypes).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  {type === 'formula' && (
                    <>
                      <label>
                        Primeiro número
                        <select required name="left">
                          {numbers.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Operação
                        <select name="operator">
                          {['+', '-', '*', '/'].map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Segundo número
                        <select name="right" required>
                          {numbers.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    </>
                  )}
                  {type === 'rollup' && (
                    <>
                      <label>
                        Base de origem
                        <select
                          required
                          name="source"
                          value={source}
                          onChange={(e) => setSource(e.target.value)}
                        >
                          <option value="">Escolher base</option>
                          {pages
                            .filter((p) => p.kind === 'database')
                            .map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.title}
                              </option>
                            ))}
                        </select>
                      </label>
                      <label>
                        Relação com este registro
                        <select required name="relation">
                          {sourceDb?.meta.fields
                            ?.filter((f) => f.type === 'relation')
                            .map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name}
                              </option>
                            ))}
                        </select>
                      </label>
                      <label>
                        Agregação
                        <select
                          name="operator"
                          value={op}
                          onChange={(e) => setOp(e.target.value)}
                        >
                          <option value="count">Contagem</option>
                          <option value="sum">Soma</option>
                        </select>
                      </label>
                      {op === 'sum' && (
                        <label>
                          Valor a somar
                          <select required name="amount">
                            {sourceDb?.meta.fields
                              ?.filter((f) => f.type === 'number')
                              .map((f) => (
                                <option key={f.id} value={f.id}>
                                  {f.name}
                                </option>
                              ))}
                          </select>
                        </label>
                      )}
                    </>
                  )}
                  {['select', 'multi', 'status'].includes(type) && (
                    <label>
                      Opções separadas por vírgula
                      <input required name="options" />
                    </label>
                  )}
                </>
              )}
              {dialog === 'sort' && (
                <select name="kind" defaultValue={view.sort || ''}>
                  <option value="">Ordem manual</option>
                  <option value="title">Nome</option>
                  {fields.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              )}
              <button className="action">Salvar</button>
            </form>
          )}
        </Dialog>
      )}
    </section>
  )
}
function LayersIcon() {
  return (
    <span className="sectionIcon">
      <Columns3 size={17} />
    </span>
  )
}
