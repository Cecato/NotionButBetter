import { useEffect, useState } from 'react'
import { Dialog } from './ui'
import { api, type Page } from './model'
type Comment = {
  id: number
  author: string
  body: string
  at: string
  resolved: number
}
export default function Discussion({
  page,
  pages,
  open,
  close,
  reader,
}: {
  page: Page
  pages: Page[]
  open: (id: string) => void
  close: () => void
  reader: boolean
}) {
  const [data, setData] = useState<{ comments: Comment[]; incoming: string[] }>(
      { comments: [], incoming: [] },
    ),
    [body, setBody] = useState('')
  const url = 'pages/' + page.id
  useEffect(() => {
    let active = true
    api(url + '/discussion').then((value) => {
      if (active) setData(value)
    })
    return () => {
      active = false
    }
  }, [url, pages])
  return (
    <Dialog title="Discussão da página" close={close}>
      <h3>Links para esta página</h3>
      {data.incoming.length ? (
        data.incoming.map((id) => (
          <button
            className="result"
            key={id}
            onClick={() => {
              close()
              open(id)
            }}
          >
            {pages.find((p) => p.id === id)?.title}
          </button>
        ))
      ) : (
        <small>Nenhuma referência encontrada.</small>
      )}
      <h3>Comentários</h3>
      {data.comments.map((c) => (
        <article key={c.id} className="comment">
          <strong>{c.author}</strong>{' '}
          <small>{new Date(c.at).toLocaleString('pt-BR')}</small>
          <p>{c.body}</p>
          {reader ? (
            <small>{c.resolved ? 'Resolvido' : 'Aberto'}</small>
          ) : (
            <button
              onClick={() =>
                api(url + '/comments/' + c.id, 'PATCH', {
                  resolved: !c.resolved,
                })
              }
            >
              {c.resolved ? 'Reabrir' : 'Resolver'}
            </button>
          )}
        </article>
      ))}
      {!reader && (
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            if (body.trim()) {
              await api(url + '/comments', 'POST', { body })
              setBody('')
            }
          }}
        >
          <label>
            Escrever comentário
            <textarea
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </label>
          <button className="action">Comentar</button>
        </form>
      )}
    </Dialog>
  )
}
