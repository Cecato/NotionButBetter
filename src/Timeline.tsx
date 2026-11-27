import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Page, Field } from './model'
import { Tool } from './ui'
const day = 86400000
function dayIndex(iso: string) {
  const n = Date.parse(iso.slice(0, 10) + 'T00:00:00Z') / day
  return Number.isFinite(n) ? Math.floor(n) : null
}
export default function Timeline({
  rows,
  fields,
  open,
}: {
  rows: Page[]
  fields: Field[]
  open: (id: string) => void
}) {
  const dates = fields.filter((f) => f.type === 'date'),
    start = (p: Page) => dayIndex(p.meta.values?.[dates[0]?.id] || ''),
    end = (p: Page) => dayIndex(p.meta.values?.[dates[1]?.id] || '')
  const [manual, setManual] = useState<number | null>(null),
    today = Math.floor(Date.now() / day)
  const first =
    manual ??
    rows.reduce<number | null>((min, p) => {
      const d = start(p)
      return d === null ? min : min === null ? d : Math.min(min, d)
    }, null) ??
    today
  const label = (n: number) =>
    new Date(n * day).toLocaleDateString('pt-BR', {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'short',
    })
  return (
    <section className="timelineView">
      <div className="monthNav">
        <Tool label="Período anterior" onClick={() => setManual(first - 14)}>
          <ChevronLeft size={16} />
        </Tool>
        {label(first)} – {label(first + 13)}
        <Tool label="Período seguinte" onClick={() => setManual(first + 14)}>
          <ChevronRight size={16} />
        </Tool>
        <button onClick={() => setManual(today)}>Hoje</button>
      </div>
      <div className="timelineScroll">
        <div className="timeGrid">
          <b>Nome</b>
          <div className="timeAxis">
            {Array.from({ length: 14 }, (_, i) => (
              <small key={i}>{new Date((first + i) * day).getUTCDate()}</small>
            ))}
          </div>
          {rows.map((p) => {
            const s = start(p),
              e = Math.max(s ?? 0, end(p) ?? s ?? 0)
            return (
              <div className="timeRow" key={p.id}>
                <button onClick={() => open(p.id)}>{p.title}</button>
                <div className="timeAxis">
                  {s === null ? (
                    <small className="noDate">Sem data</small>
                  ) : s <= first + 13 && e >= first ? (
                    <button
                      className="duration"
                      title={label(s) + ' – ' + label(e)}
                      style={{
                        gridColumn:
                          Math.max(s - first, 0) +
                          1 +
                          ' / ' +
                          (Math.min(e - first, 13) + 2),
                      }}
                      onClick={() => open(p.id)}
                    >
                      {p.title}
                    </button>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
