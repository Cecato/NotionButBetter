import { test, expect } from '@playwright/test'
test('calendário e linha do tempo exibem o registro nas datas informadas', async ({
  page,
  request,
}) => {
  const create = async (data: object) =>
    (await (await request.post('/api/pages', { data })).json()).id
  const db = await create({ title: 'Calendário editorial', kind: 'database' }),
    row = await create({ parent: db, title: 'Publicação' })
  const date = new Date(),
    iso =
      date.getFullYear() +
      '-' +
      String(date.getMonth() + 1).padStart(2, '0') +
      '-02'
  await request.patch('/api/pages/' + db, {
    data: {
      meta: {
        fields: [
          { id: 'a', name: 'Início', type: 'date' },
          { id: 'b', name: 'Fim', type: 'date' },
        ],
        views: [
          { id: 'cal', type: 'calendar', name: 'Calendário' },
          { id: 'time', type: 'timeline', name: 'Cronograma' },
        ],
      },
    },
  })
  await request.patch('/api/pages/' + row, {
    data: { meta: { values: { a: iso, b: iso.slice(0, -2) + '05' } } },
  })
  await page.goto('/#' + db)
  await expect(page.locator('.cal')).toContainText('Publicação')
  await page.getByRole('button', { name: 'Cronograma', exact: true }).click()
  await expect(page.locator('.duration')).toHaveText('Publicação')
  expect(
    await page
      .locator('.duration')
      .evaluate((n) => (n as HTMLElement).style.gridColumn),
  ).toBe('1 / 5')
})
test('navegação em tela estreita', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByLabel('Abrir barra lateral').click()
  await page
    .locator('aside')
    .getByRole('button', { name: 'Guia do workspace', exact: true })
    .click()
  await expect(page.getByLabel('Título da página')).toHaveValue(
    'Guia do workspace',
  )
  await expect(page.locator('aside')).toHaveCount(0)
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390)
  await page.screenshot({ path: info.outputPath('mobile.png') })
})

test('colunas mantêm dois blocos editáveis lado a lado', async ({
  page,
  request,
}) => {
  const { id } = await (
    await request.post('/api/pages', { data: { title: 'Colunas' } })
  ).json()
  await page.goto('/#' + id)
  await page.locator('.bn-editor').click()
  await page.keyboard.type('/colunas')
  await page.keyboard.press('Enter')
  const group = page.locator('.node-columns + .bn-block-group')
  const cells = group.locator(':scope > .bn-block-outer')
  await expect(cells).toHaveCount(2)
  const first = await cells.first().boundingBox(),
    second = await cells.last().boundingBox()
  expect(second!.x).toBeGreaterThan(first!.x)
  expect(Math.abs(second!.y - first!.y)).toBeLessThan(2)
  await cells.last().locator('p').click()
  await page.keyboard.type('Direita')
  await page.reload()
  await expect(cells.last()).toContainText('Direita')
})
