import { test, expect } from '@playwright/test'
import { zipSync, strToU8 } from 'fflate'
test('ZIP Markdown importa hierarquia, arquivo e links internos', async ({
  page,
  request,
}) => {
  await page.goto('/#guide')
  await expect(page.locator('.bn-editor')).toBeVisible()
  const zip = zipSync({
    'Livro.md': strToU8('# Livro\n\n[Capítulo](Livro/Capitulo.md)'),
    'Livro/Capitulo.md': strToU8(
      '# Capítulo\n\nConteúdo persistido [anexo](nota.txt)',
    ),
    'Livro/nota.txt': strToU8('anexo persistido'),
  })
  await page.getByLabel('Menu da página').click()
  await page.getByText('Importar e exportar', { exact: true }).click()
  await page
    .locator('input[type=file]')
    .setInputFiles({
      name: 'Notion.zip',
      mimeType: 'application/zip',
      buffer: Buffer.from(zip),
    })
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const { pages } = await (await request.get('/api/state')).json()
  const parent = pages.find((p: any) => p.title === 'Livro'),
    child = pages.find((p: any) => p.title === 'Capítulo')
  expect(parent.parent).toBe('guide')
  expect(child.parent).toBe(parent.id)
  await page.goto('/#' + child.id)
  const editor = page.locator('.bn-editor')
  await expect(editor).toContainText('Conteúdo persistido')
  const href = await editor.locator('a').first().getAttribute('href')
  expect(await (await request.get(href!)).text()).toBe('anexo persistido')
  expect(
    (await (await request.get('/api/pages/' + child.id + '/discussion')).json())
      .incoming,
  ).toContain(parent.id)
})
test('fórmula e rollup refletem alterações do dado de origem', async ({
  page,
  request,
}) => {
  const create = async (data: object) =>
    (await (await request.post('/api/pages', { data })).json()).id
  const db = await create({ title: 'Custos', kind: 'database' }),
    sources = await create({ title: 'Itens', kind: 'database' })
  const patch = (id: string, meta: object) =>
    request.patch('/api/pages/' + id, { data: { meta } })
  await patch(sources, {
    fields: [
      { id: 'target', name: 'Projeto', type: 'relation' },
      { id: 'n', name: 'Valor', type: 'number' },
    ],
  })
  await patch(db, {
    fields: [
      { id: 'a', name: 'Horas', type: 'number' },
      { id: 'b', name: 'Taxa', type: 'number' },
      {
        id: 'result',
        name: 'Subtotal',
        type: 'formula',
        left: 'a',
        right: 'b',
        operator: '*',
      },
      {
        id: 'total',
        name: 'Custo dos itens',
        type: 'rollup',
        source: sources,
        relation: 'target',
        operator: 'sum',
        amount: 'n',
      },
    ],
  })
  const row = await create({ parent: db, title: 'Pesquisa' }),
    item = await create({ parent: sources, title: 'Livro' })
  await patch(row, { values: { a: '4', b: '25' } })
  await patch(item, { values: { target: row, n: '12' } })
  await page.goto('/#' + db)
  const cells = page.locator('tbody tr').first().locator('td')
  await expect(cells.nth(3)).toHaveText('100')
  await expect(cells.nth(4)).toHaveText('12')
  await patch(item, { values: { n: '34' } })
  await expect(cells.nth(4)).toHaveText('34')
})
test('equação, sumário e movimentação de blocos', async ({ page, request }) => {
  const { id } = await (
    await request.post('/api/pages', { data: { title: 'Caderno' } })
  ).json()
  await page.goto('/#' + id)
  const ed = page.locator('.bn-editor')
  await ed.click()
  await page.keyboard.type('# Titulo')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Segundo')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Terceiro')
  await page.keyboard.press('Alt+ArrowUp')
  await expect(ed).toHaveText(/Titulo.*Terceiro.*Segundo/s)
  await page.keyboard.press('Control+End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('/sumario')
  await page.keyboard.press('Enter')
  await expect(ed.getByRole('navigation', { name: 'Sumário' })).toContainText(
    'Titulo',
  )
  await page.keyboard.press('Control+End')
  await page.keyboard.type('/latex')
  await page.keyboard.press('Enter')
  await expect(ed.locator('.katex').first()).toBeVisible()
})
