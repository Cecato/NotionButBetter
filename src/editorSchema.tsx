import { useState } from 'react'
import {
  BlockNoteSchema,
  defaultBlockSpecs,
  createCodeBlockSpec,
  type BlockNoteEditor,
} from '@blocknote/core'
import { createReactBlockSpec, useEditorChange } from '@blocknote/react'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import hljs from 'highlight.js/lib/core'
import js from 'highlight.js/lib/languages/javascript'
import ts from 'highlight.js/lib/languages/typescript'
import json from 'highlight.js/lib/languages/json'
import python from 'highlight.js/lib/languages/python'
import 'highlight.js/styles/github.css'
import type { CodeBlockOptions } from '@blocknote/core'
function Outline({ editor }: { editor: BlockNoteEditor<any, any, any> }) {
  const [, refresh] = useState(0)
  useEditorChange(() => refresh((x) => x + 1), editor)
  const headings: { id: string; title: string }[] = []
  editor.forEachBlock((b) => {
    if (b.type === 'heading' && Array.isArray(b.content))
      headings.push({
        id: b.id,
        title: b.content.map((c) => ('text' in c ? c.text : '')).join(''),
      })
    return true
  })
  return (
    <nav contentEditable={false} className="outline" aria-label="Sumário">
      {headings.length ? (
        headings.map((h) => (
          <button
            key={h.id}
            onClick={() => {
              editor.setTextCursorPosition(h.id)
              editor.focus()
              document
                .querySelector('[data-id="' + CSS.escape(h.id) + '"]')
                ?.scrollIntoView({ block: 'center' })
            }}
          >
            {h.title}
          </button>
        ))
      ) : (
        <small>Adicione um título para montar o sumário.</small>
      )}
    </nav>
  )
}
const callout = createReactBlockSpec(
  { type: 'callout', propSchema: {}, content: 'inline' },
  {
    render: ({ contentRef }) => (
      <div className="callout">
        <span contentEditable={false}>💡</span>
        <div ref={contentRef} />
      </div>
    ),
  },
)
const toc = createReactBlockSpec(
  { type: 'toc', propSchema: {}, content: 'none' },
  { render: ({ editor }) => <Outline editor={editor} /> },
)
const equation = createReactBlockSpec(
  {
    type: 'equation',
    propSchema: { latex: { default: 'x^2' } },
    content: 'none',
  },
  {
    render: ({ block, editor }) => (
      <div className="equation" contentEditable={false}>
        <div
          dangerouslySetInnerHTML={{
            __html: katex.renderToString(block.props.latex, {
              displayMode: true,
              throwOnError: false,
              trust: false,
            }),
          }}
        />
        {editor.isEditable && (
          <label>
            LaTeX{' '}
            <input
              aria-label="Expressão LaTeX"
              defaultValue={block.props.latex}
              key={block.props.latex}
              onBlur={(e) => {
                if (e.target.value !== block.props.latex)
                  editor.updateBlock(block, {
                    props: { latex: e.target.value },
                  })
              }}
            />
          </label>
        )}
      </div>
    ),
  },
)
const embed = createReactBlockSpec(
  { type: 'embed', propSchema: { url: { default: '' } }, content: 'none' },
  {
    render: ({ block, editor }) => (
      <div className="embed" contentEditable={false}>
        {editor.isEditable && (
          <label>
            Endereço HTTPS{' '}
            <input
              type="url"
              defaultValue={block.props.url}
              key={block.props.url}
              onBlur={(e) => {
                if (!e.target.value || /^https:\/\//i.test(e.target.value))
                  editor.updateBlock(block, { props: { url: e.target.value } })
              }}
            />
          </label>
        )}
        {/^https:\/\//i.test(block.props.url) && (
          <>
            <iframe
              sandbox="allow-scripts allow-presentation"
              title="Conteúdo incorporado"
              loading="lazy"
              referrerPolicy="no-referrer"
              src={block.props.url}
            />
            <a href={block.props.url} target="_blank" rel="noreferrer">
              Abrir conteúdo original
            </a>
          </>
        )}
      </div>
    ),
  },
)
const supported: NonNullable<CodeBlockOptions['supportedLanguages']> = {
  text: { name: 'Texto' },
}
for (const [lang, definition] of Object.entries({
  javascript: js,
  typescript: ts,
  json,
  python,
})) {
  hljs.registerLanguage(lang, definition)
  supported[lang] = {
    name: lang,
    createPreview(block) {
      const dom = document.createElement('pre')
      const source = Array.isArray(block.content)
        ? block.content.map((c) => ('text' in c ? c.text : '')).join('')
        : ''
      dom.innerHTML = hljs.highlight(source, { language: lang }).value
      return { dom }
    },
  }
}
supported.latex = {
  name: 'LaTeX',
  createPreview(block) {
    const dom = document.createElement('div')
    katex.render(
      Array.isArray(block.content)
        ? block.content.map((c) => ('text' in c ? c.text : '')).join('')
        : '',
      dom,
      { displayMode: true, throwOnError: false, trust: false },
    )
    return { dom }
  },
}
const columns = createReactBlockSpec(
  { type: 'columns', propSchema: {}, content: 'none' },
  {
    render: () => (
      <small contentEditable={false} className="columnsLabel">
        Colunas
      </small>
    ),
  },
)
export const schema = BlockNoteSchema.create({
  blockSpecs: {
    ...defaultBlockSpecs,
    callout: callout(),
    toc: toc(),
    columns: columns(),
    equation: equation(),
    embed: embed(),
    codeBlock: createCodeBlockSpec({ supportedLanguages: supported }),
  },
})
