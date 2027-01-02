import { expect, test, type Page } from '@playwright/test'
import type { CoreCapabilities } from '../../src/api/owner'
import { start } from './server.mjs'

const core: CoreCapabilities = {
  version: 1,
  engine: 'rust',
  context: true,
  tools: true,
  recovery: true,
  gameProbe: true,
  conditionalRepair: true,
  outputCheck: true,
}

async function openAgent(page: Page) {
  await page.click('#settings')
  await page.locator('#preferences .agent-tab').click()
  await expect(page.getByLabel('Стратегия', { exact: true })).toBeVisible()
}

test('agent settings show only supported Core features from the current local catalog', async ({ page }) => {
  const app = await start()
  try {
    let advertised: unknown
    let requests = 0
    await page.route('**/catalog', async (route) => {
      requests++
      const data = await (await route.fetch()).json()
      await route.fulfill({ json: { ...data, core: advertised } })
    })
    await page.goto(app.url)
    await openAgent(page)
    const panel = page.locator('.agent-settings')
    const label = panel.getByText('Kepos Core · Rust', { exact: true })
    await expect(label).toHaveCount(0)
    await expect(panel).not.toContainText('выход по Q')
    expect(requests).toBe(1)

    advertised = {
      ...core,
      sdkTest: true,
      siteRead: true,
      siteDownload: true,
      editReview: 'parallel',
      editProfiles: true,
      draftProfiles: true,
      editMemory: true,
      editVariants: ['classic-v1', 'precise-v1', 'memory-v1', 'plan-v1', 'future-v1'],
      readers: ['read_python_definition', 'read_' + 'a'.repeat(35)],
    }
    await page.reload()
    await openAgent(page)
    await expect(label).toBeVisible()
    await expect(panel).toContainText('Точечные правки и генерация по частям')
    await expect(panel).toContainText('состояние очереди')
    await expect(panel).toContainText('Проверки идут параллельно')
    const profile = page.getByLabel('Промпт правки', { exact: true })
    const writing = page.getByLabel('Промпт генерации', { exact: true })
    await expect(writing).toHaveValue('classic-v1')
    await writing.selectOption('compact-v1')
    await expect(panel).toContainText('Лимит ответа прежний')
    await expect(profile).toHaveValue('classic-v1')
    await profile.selectOption('precise-v1')
    await expect(panel).toContainText('пример замены кода')
    await expect(panel).toContainText('смену кадра после D и выход по Q')
    await expect(panel).toContainText('Запусти demo.py, если будет ошибка')
    await expect(panel).toContainText('Ожидаемый вывод: 42')
    await expect(panel).toContainText('/save-test')
    await expect(panel).toContainText('/site https://')
    await expect(panel).toContainText('/download')
    expect(requests).toBe(2)
    await page.reload()
    await openAgent(page)
    await expect(profile).toHaveValue('precise-v1')
    await profile.selectOption('memory-v1')
    await expect(panel).toContainText('трёх последних замен')
    await page.reload()
    await openAgent(page)
    await expect(profile).toHaveValue('memory-v1')
    await expect(profile.locator('option')).toHaveCount(4)
    await profile.selectOption('plan-v1')
    await expect(panel).toContainText('до четырёх требований')
    await page.reload()
    await openAgent(page)
    await expect(profile).toHaveValue('plan-v1')
    await expect(writing).toHaveValue('compact-v1')
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(label).toBeVisible()
    await panel.getByText('Навыки чтения · 2').click()
    await expect(panel.getByText('read_python_definition')).toBeVisible()
    expect(await panel.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
    await page.setViewportSize({ width: 1340, height: 860 })

    advertised = { ...core, gameProbe: false, recovery: false, conditionalRepair: false, outputCheck: false }
    await page.reload()
    await openAgent(page)
    await expect(label).toBeVisible()
    await expect(panel.locator('.agent-readers')).toHaveCount(0)
    await expect(profile).toHaveCount(0)
    await expect(writing).toHaveCount(0)
    await expect(panel).not.toContainText('два запроса к модели')
    await expect(panel).not.toContainText('состояние очереди')
    await expect(panel).not.toContainText('Запусти demo.py')
    await expect(panel).not.toContainText('Ожидаемый вывод: 42')
    await expect(panel).not.toContainText('/save-test')
    await expect(panel).not.toContainText('/site https://')
    await expect(panel).not.toContainText('/download')
    await expect(panel).not.toContainText('выход по Q')

    for (const invalid of [
      { version: 2 },
      { engine: 'other' },
      { tools: false },
      { gameProbe: 'yes' },
      { sdkTest: 'yes' },
      { siteRead: 'yes' },
      { siteDownload: true },
      { siteRead: true, siteDownload: 'yes' },
      { readers: ['read_../file'] },
      { editReview: true },
      { editProfiles: 'unknown' },
      { editMemory: 'unknown' },
      { editProfiles: true, editVariants: ['classic-v1', 'classic-v1'] },
      { draftProfiles: ['other'] },
    ]) {
      advertised = { ...core, ...invalid }
      await page.reload()
      await openAgent(page)
      await expect(label).toHaveCount(0)
      await expect(panel).not.toContainText('выход по Q')
    }
  } finally {
    await app.stop()
  }
})

test('composer previews a conditional repair only for a capable local host and never submits the draft', async ({
  page,
}) => {
  const app = await start()
  try {
    let advertised: CoreCapabilities | undefined = core
    await page.route('**/catalog', async (route) => {
      const data = await (await route.fetch()).json()
      await route.fulfill({ json: { ...data, core: advertised } })
    })
    await page.goto(app.url)
    const picker = page.locator('.turn-picker')
    const field = page.locator('#input')
    const hint = picker.locator('.turn-scope')
    const question = 'Запусти demo.py, если будет ошибка — исправь её'
    await picker.getByRole('button', { name: 'Агент', exact: true }).click()
    await field.fill(question)
    await expect(hint).toHaveAttribute('title', 'При сбое · demo.py')
    const assertion = 'Запусти demo.py\nОжидаемый вывод: 42'
    await field.fill(assertion)
    await expect(hint).toHaveAttribute('title', 'Сверка вывода · demo.py')
    await field.fill('Исправь demo.py')
    await expect(hint).toHaveAttribute('title', 'demo.py')
    advertised = undefined
    await page.reload()
    await picker.getByRole('button', { name: 'Агент', exact: true }).click()
    await field.fill(question)
    await expect(hint).toContainText('Условная правка недоступна')
    await field.fill(assertion)
    await expect(hint).toContainText('Сверка вывода недоступна')
    expect(app.calls).toHaveLength(0)
  } finally {
    await app.stop()
  }
})

async function remoteSession(page: Page, address: string) {
  const url = new URL(address)
  await page.route(url.origin + '/', async (route) => {
    const response = await route.fetch()
    const body = (await response.text()).replace('<html ', '<html data-ekza="true" data-remote="true" ')
    await route.fulfill({ response, body })
  })
  await page.addInitScript((session) => {
    window.ekzaKepos = {
      leave() {},
      request(path, data, signal) {
        return fetch(path, {
          method: 'POST',
          headers: { 'X-Session': session, 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
          signal,
        })
      },
    }
  }, url.hash.slice(1))
  return url.origin
}

test('a remote catalog cannot advertise the local core even for a branch-scoped Ekza agent', async ({
  page,
}) => {
  const app = await start()
  try {
    const origin = await remoteSession(page, app.url)
    let remoteCore: unknown
    await page.route('**/catalog', async (route) => {
      const data = await (await route.fetch()).json()
      await route.fulfill({ json: { ...data, core, remoteCore, agentScope: 'branch' } })
    })
    await page.goto(origin)
    await openAgent(page)
    await expect(page.locator('.agent-settings')).not.toContainText('Kepos Core')
    await expect(page.locator('.agent-settings')).not.toContainText('выход по Q')
    remoteCore = {
      version: 1,
      engine: 'rust',
      branch: { editVariants: ['classic-v1', 'plan-v1'], draftProfiles: true },
    }
    await page.reload()
    await openAgent(page)
    await expect(page.locator('.agent-settings')).toContainText('Kepos Core · Rust')
    await expect(page.locator('.agent-settings')).not.toContainText('выход по Q')
    await expect(page.getByLabel('Промпт генерации', { exact: true })).toBeVisible()
    const profile = page.getByLabel('Промпт правки', { exact: true })
    await profile.selectOption('plan-v1')
    await expect(profile).toHaveValue('plan-v1')
  } finally {
    await app.stop()
  }
})

test('Ekza remembers the model per computer and never replaces an unavailable explicit choice', async ({
  page,
}) => {
  const app = await start()
  try {
    const origin = await remoteSession(page, app.url)
    let computer = 'RTX'
    let installed = true
    await page.route('**/catalog', (route) =>
      route.fulfill({
        json: {
          models: [
            { id: 'ollama:default', name: 'Gemma' },
            ...(installed ? [{ id: 'ollama:mtp', name: 'Gemma MTP' }] : []),
          ],
          remoteCore: { engine: 'rust', version: 1, computer },
        },
      }),
    )
    await page.route('**/memory', (route) => route.fulfill({ json: { rows: [{ id: 'ollama:mtp' }] } }))
    await page.goto(origin)
    const picker = page.locator('#model')
    await expect(picker).toHaveValue('ollama:default')
    await page.locator('.options-toggle').click()
    await expect(page.locator('.model-host')).toContainText('RTX')
    await picker.selectOption('ollama:mtp')
    await expect(page.locator('.model-host')).toContainText('в памяти')
    await expect(page.locator('.model-title')).toHaveText('Gemma MTP')
    computer = 'Mac'
    await page.reload()
    await expect(picker).toHaveValue('ollama:default')
    computer = 'RTX'
    await page.setViewportSize({ width: 360, height: 720 })
    await page.reload()
    await expect(picker).toHaveValue('ollama:mtp')
    await page.locator('.options-toggle').click()
    await expect(page.locator('.model-host')).toBeVisible()
    installed = false
    await page.click('#refresh')
    await expect(picker).toHaveValue('')
    await expect(page.locator('.model-title')).toHaveText('Выберите модель')
  } finally {
    await app.stop()
  }
})
