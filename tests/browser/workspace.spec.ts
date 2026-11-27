import { test, expect } from '@playwright/test'
test('desfazer, refazer, comandos e exportação Markdown', async ({
  page,
  request,
}) => {
  const p = await (
    await request.post('/api/pages', { data: { title: 'Manual' } })
  ).json()
  await page.goto('/#' + p.id)
  const editor = page.locator('.bn-editor')
  await editor.click()
  await page.keyboard.type('Texto recuperado')
  await page.keyboard.press('Control+z')
  await expect(editor).not.toContainText('Texto recuperado')
  await page.keyboard.press('Control+Shift+z')
  await expect(editor).toContainText('Texto recuperado')
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('/')
  await expect(
    page.locator('[role="listbox"],.bn-suggestion-menu').first(),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Menu da página' }).click()
  await page.getByRole('button', { name: 'Importar e exportar' }).click()
  await page
    .locator('input[type=file]')
    .setInputFiles({
      name: 'texto.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from('## Referências importadas'),
    })
  await expect(editor).toContainText('Referências importadas')
  await page.getByRole('button', { name: 'Menu da página' }).click()
  await page.getByRole('button', { name: 'Importar e exportar' }).click()
  const downloaded = page.waitForEvent('download')
  await page
    .getByRole('button', { name: 'Exportar documento · MD', exact: true })
    .click()
  const file = await downloaded
  expect(file.suggestedFilename()).toBe('Manual.md')
  const stream = await file.createReadStream()
  const chunks = []
  for await (const chunk of stream!) chunks.push(chunk)
  expect(Buffer.concat(chunks).toString()).toContain(
    '## Referências importadas',
  )
})
test('tabela e quadro compartilham o mesmo registro', async ({
  page,
}, info) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Novo', exact: true }).click()
  await page
    .getByRole('dialog')
    .getByLabel('Nome', { exact: true })
    .fill('Pesquisa visual')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.locator('table')).toContainText('Pesquisa visual')
  await page.screenshot({ path: info.outputPath('workspace.png') })
  await page.getByRole('button', { name: 'Quadro', exact: true }).click()
  await page
    .locator('.board')
    .getByRole('button', { name: 'Pesquisa visual' })
    .click()
  await expect(page.getByLabel('Título da página')).toHaveValue(
    'Pesquisa visual',
  )
})
test('edição colaborativa, reconexão e persistência em sessão nova', async ({
  page,
  browser,
  request,
  baseURL,
}) => {
  const p = await (
    await request.post('/api/pages', { data: { title: 'Documento de teste' } })
  ).json()
  const url = baseURL + '/#' + p.id
  const b = await browser.newContext(),
    peer = await b.newPage()
  await Promise.all([page.goto(url), peer.goto(url)])
  const e = page.locator('.bn-editor'),
    f = peer.locator('.bn-editor')
  await e.click()
  await page.keyboard.type('Primeira ideia')
  await expect(f).toContainText('Primeira ideia')
  await b.setOffline(true)
  await f.click()
  await peer.keyboard.press('End')
  await peer.keyboard.type(' offline')
  await e.click()
  await page.keyboard.press('Home')
  await page.keyboard.type('Equipe ')
  await b.setOffline(false)
  await expect(e).toContainText('offline', { timeout: 20000 })
  await expect(f).toContainText('Equipe')
  await b.close()
  const fresh = await browser.newPage()
  await fresh.goto(url)
  await expect(fresh.locator('.bn-editor')).toContainText('Primeira ideia')
  await fresh.close()
})
test('navegação, criação, busca e lixeira pela interface', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByLabel('Título da página')).toHaveValue(
    'Central do workspace',
  )
  await page.getByRole('button', { name: 'Nova página', exact: true }).click()
  await page.getByLabel('Nome da página').fill('Plano editorial')
  await page.getByRole('button', { name: 'Criar página', exact: true }).click()
  await expect(page.getByLabel('Título da página')).toHaveValue(
    'Plano editorial',
  )
  await page.keyboard.press('Control+k')
  await page.getByPlaceholder('Pesquisar páginas…').fill('editorial')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Plano editorial' })
    .click()
  await page.getByRole('button', { name: 'Menu da página' }).click()
  await page.getByRole('button', { name: 'Mover para lixeira' }).click()
  await page.getByRole('button', { name: 'Lixeira', exact: true }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Plano editorial' })
    .click()
  await expect(page.getByText('A lixeira está vazia.')).toBeVisible()
})
