import { test, expect } from '@playwright/test'
test('três sessões editam o mesmo documento', async ({
  browser,
  request,
  baseURL,
}) => {
  const { id } = await (
    await request.post('/api/pages', { data: { title: 'Sala da equipe' } })
  ).json()
  const sessions = await Promise.all(
    Array.from({ length: 3 }, () => browser.newContext()),
  )
  try {
    const tabs = await Promise.all(sessions.map((c) => c.newPage()))
    await Promise.all(
      tabs.map(async (p) => {
        await p.goto(baseURL + '/#' + id)
        await p.locator('.bn-editor p').first().click()
      }),
    )
    await Promise.all(
      tabs.map(async (p, i) => {
        await p.locator('.bn-editor').focus()
        await p.keyboard.insertText('pessoa' + i)
        await expect(p.locator('.bn-editor')).toContainText('pessoa' + i)
      }),
    )
    for (const tab of tabs)
      for (let i = 0; i < 3; i++)
        await expect(tab.locator('.bn-editor')).toContainText('pessoa' + i)
  } finally {
    await Promise.all(sessions.map((c) => c.close()))
  }
})
test('referência e comentário persistem e podem ser resolvidos', async ({
  page,
  request,
}) => {
  const create = async (title: string) =>
    (await (await request.post('/api/pages', { data: { title } })).json()).id
  const targetTitle = 'Destino da referência ' + crypto.randomUUID()
  const a = await create('Origem da referência'),
    b = await create(targetTitle)
  await page.goto('/#' + a)
  await expect(page.locator('.bn-editor')).toBeVisible()
  await page.getByLabel('Menu da página').click()
  await page.getByText('Inserir link interno', { exact: true }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: targetTitle })
    .click()
  await expect
    .poll(
      async () =>
        (await (await request.get('/api/pages/' + b + '/discussion')).json())
          .incoming,
    )
    .toContain(a)
  await page.goto('/#' + b)
  await page.getByLabel('Discussão e referências').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Origem da referência')
  await dialog.getByLabel('Escrever comentário').fill('Revisar referências')
  await dialog.getByRole('button', { name: 'Comentar', exact: true }).click()
  await dialog.getByRole('button', { name: 'Resolver', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'Reabrir' })).toBeVisible()
})
