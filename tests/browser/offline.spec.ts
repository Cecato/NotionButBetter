import { test, expect } from '@playwright/test'
test('reabertura totalmente desconectada e sincronização posterior', async ({
  page,
  context,
  request,
}) => {
  const { id } = await (
    await request.post('/api/pages', { data: { title: 'Documento de campo' } })
  ).json()
  await page.goto('/#' + id)
  const editor = page.locator('.bn-editor')
  await editor.click()
  await page.keyboard.insertText('Observações')
  await expect
    .poll(() =>
      page.evaluate(
        async () =>
          !!navigator.serviceWorker.controller &&
          !!(await caches.match('/api/state')),
      ),
    )
    .toBeTruthy()
  await context.setOffline(true)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(editor).toContainText('Observações')
  await editor.locator('p').filter({ hasText: 'Observações' }).click()
  await page.keyboard.press('End')
  await page.keyboard.insertText(' retomadas')
  await expect(editor).toContainText('retomadas')
  await context.setOffline(false)
  await expect
    .poll(
      async () =>
        (
          await (
            await request.get('/api/search?q=Observa%C3%A7%C3%B5es')
          ).json()
        ).includes(id),
      { timeout: 20000 },
    )
    .toBeTruthy()
  await expect
    .poll(
      async () =>
        (await (await request.get('/api/search?q=retomadas')).json()).includes(
          id,
        ),
      { timeout: 20000 },
    )
    .toBeTruthy()
})
test('documento com mil blocos pode ser aberto e editado', async ({
  page,
  request,
}) => {
  const { id } = await (
    await request.post('/api/pages', { data: { title: 'Acervo extenso' } })
  ).json()
  await page.goto('/#' + id)
  const editor = page.locator('.bn-editor')
  await editor.click()
  await page.getByLabel('Menu da página').click()
  await page.getByText('Importar e exportar', { exact: true }).click()
  const text = Array.from(
    { length: 1000 },
    (_, i) => 'Parágrafo ' + i + ' do acervo.',
  ).join('\n\n')
  await page
    .locator('input[type=file]')
    .setInputFiles({
      name: 'livro.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from(text),
    })
  await expect(editor).toContainText('Parágrafo 999 do acervo.')
  await page.reload()
  await expect(editor).toContainText('Parágrafo 999 do acervo.')
  await editor
    .locator('p')
    .filter({ hasText: 'Parágrafo 999 do acervo.' })
    .click()
  await page.keyboard.press('End')
  await page.keyboard.insertText(' Revisado.')
  await expect(editor).toContainText('Parágrafo 999 do acervo. Revisado.')
})
