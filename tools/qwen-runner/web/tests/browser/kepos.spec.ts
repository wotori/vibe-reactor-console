import { execFileSync } from 'node:child_process'
import { expect, test as base, type Locator, type Page } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { start } from './server.mjs'
import { site } from './site.mjs'

const test = base.extend<{ app: Awaited<ReturnType<typeof start>> }>({
  app: async ({ page }, use, info) => {
    const app = await start(false, info.tags.includes('@sensors'))
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.stack ?? error.message))
    try {
      await use(app)
    } finally {
      await app.stop()
      expect(errors).toEqual([])
    }
  },
})

async function enter(page: Page, url: string) {
  await page.goto(url)
  await expect(page.locator('#model option')).toHaveCount(2)
  await expect(page.locator('#model')).toHaveValue('ollama:fixture')
  expect(new URL(page.url()).hash).toBe('')
}
async function options(page: Page) {
  if (!(await page.locator('#generationOptions').isVisible())) await page.click('.options-toggle')
}
async function chooseMode(page: Page, mode: 'chat' | 'agent' = 'agent') {
  const picker = page.locator('.turn-picker')
  await expect(picker).toBeVisible()
  const select = picker.locator('select')
  if (await select.isVisible()) await select.selectOption(mode)
  else await picker.getByRole('button', { name: mode === 'chat' ? 'Чат' : 'Агент', exact: true }).click()
  await expect(picker).toHaveAttribute('data-mode', mode)
}
async function ask(page: Page, value: string) {
  await page.locator('#input').fill(value)
  await page.locator('#input').press('Enter')
}
function expectInitialProgram(request: string) {
  const action = JSON.parse(request)
  expect(action.window).toMatchObject({ start: 1, end: 1, text: 'print(1)\n' })
  expect(action).not.toHaveProperty('source')
}
async function select(page: Page, selector: string) {
  await page
    .locator(selector)
    .last()
    .evaluate((node) => {
      const range = new Range()
      range.selectNodeContents(node.firstChild!)
      getSelection()!.removeAllRanges()
      getSelection()!.addRange(range)
    })
  await expect(page.locator('#selection')).toBeVisible()
}
async function saved(page: Page) {
  await expect(page.locator('#send')).toContainText('Отправить')
  await expect(page.locator('.answer .content').last()).not.toHaveAttribute('data-at', 'pending')
}

test('Art favorites stay outside chat history until a question is sent', async ({ app, page }) => {
  const bin = '../../kepos-core/target/release/'
  for (const index of ['0', '1', '0']) {
    const data = JSON.parse(execFileSync(bin + 'kepos-core', ['art', '42', index], { encoding: 'utf8' }))
    const result = execFileSync(bin + 'kepos-native', ['stdio'], {
      env: { HOME: app.dir },
      encoding: 'utf8',
      timeout: 5000,
      input: JSON.stringify({ route: '/art/save', data }) + '\n',
    })
    expect(JSON.parse(result).body.saved).toBe(true)
  }
  await enter(page, app.url)
  expect(app.count()).toBe(0)
  await page.fill('#input', 'Не потерять этот текст')
  await page.click('#openArtBox')
  const box = page.locator('#artBox')
  await expect(box.locator('article')).toHaveCount(2)
  await box.getByText('Обсудить', { exact: true }).first().click()
  await expect(box.getByRole('alert')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('#input')).toHaveValue('Не потерять этот текст')
  await page.fill('#input', '')
  await page.click('#openArtBox')
  await page.setViewportSize({ width: 375, height: 760 })
  await expect(box.locator('article')).toHaveCount(2)
  expect(await box.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.setViewportSize({ width: 1340, height: 860 })
  await box.getByLabel('Тема карточки').selectOption('Философия')
  await expect(box.locator('article')).toHaveCount(1)
  await box.getByLabel('Поиск по карточкам').fill('дРУЖБУ')
  await expect(box.locator('h3')).toHaveText('Сад Эпикура')
  await box.getByText('Обсудить', { exact: true }).click()
  await expect(page.locator('#input')).toHaveValue(/Сад Эпикура[\s\S]*Главные мысли/)
  expect(app.count()).toBe(0)
  await page.locator('#input').press('Enter')
  await saved(page)
  expect(app.count()).toBe(1)
  await page.click('#openArtBox')
  await box.getByText('Убрать из избранного').first().click()
  await box.getByText('Удалить', { exact: true }).click()
  await expect(box.locator('article')).toHaveCount(1)
  expect(app.count()).toBe(1)
})

test('delete one exchange from the middle and keep the draft, later replies and navigation', async ({
  page,
  app,
}) => {
  const id = app.seed(4)
  const chat = app.read(id)
  chat.turns[1].question = 'Ненужная проверка'
  chat.turns[1].answer = 'Служебный ответ'
  chat.notes.push({
    ...chat.notes[0],
    at: 't1',
    id: 'star',
    side: 'question',
    quote: chat.turns[1].question,
    insight: true,
  })
  app.save(chat)
  await enter(page, app.url)
  await page.goto(new URL(app.url).origin + '/?chat=' + id + '&branch=root&turn=t1&side=question')
  const remove = page.locator('article.user').nth(1).getByRole('button', { name: 'Удалить вопрос и ответ' })
  await page.fill('#input', 'Черновик продолжения')
  await remove.click()
  await expect(page.locator('#actionTitle')).toHaveText('Удалить вопрос и ответ?')
  await expect(page.locator('#snippet')).toHaveText('Ненужная проверка')
  await expect(page.locator('#caption')).toContainText('выделения (1)')
  await expect(page.locator('#cancel')).toBeFocused()
  await page.keyboard.press('Escape')
  expect(app.read(id).turns).toHaveLength(4)
  await remove.click()
  await page.click('#apply')
  await expect(page.locator('#map button')).toHaveCount(3)
  await expect(page.locator('#map [data-insight]')).toHaveCount(0)
  await expect(page.locator('article.user').nth(1)).toContainText('датчика 2?')
  await expect(page.locator('article.answer')).toHaveCount(3)
  await expect(page.locator('#input')).toHaveValue('Черновик продолжения')
  await expect(page).toHaveURL(new URL(app.url).origin + '/?chat=' + id + '&branch=root')
  await page.press('#input', 'Enter')
  await saved(page)
  expect(JSON.stringify(app.calls.at(-1)!.messages)).not.toMatch(/Ненужная|Служебный/)
  await page.reload()
  await expect(page.locator('article.user')).toHaveCount(4)
  await expect(page.locator('#messages')).not.toContainText('Ненужная проверка')
  await expect(page.locator('article.user').last()).toContainText('Черновик продолжения')
})

test('delete one exchange protects the fork point and leaves an empty branch usable', async ({
  page,
  app,
}) => {
  const id = app.seed(2)
  const chat = app.read(id)
  chat.branches.push({
    id: 'child',
    parent: 'root',
    at: 't1',
    title: 'Детали',
    quote: 'Разберём',
    side: 'answer',
    start: 0,
  })
  chat.turns.push({
    id: 't2',
    branch: 'child',
    question: 'Удаляемый тест',
    answer: 'OK',
    model: 'ollama:fixture',
  })
  app.save(chat)
  await enter(page, app.url)
  await page.locator('.tree .title').first().click()
  const remove = page.locator('.delete-turn')
  await remove.last().click()
  await expect(page.locator('#notice')).toContainText('отходит ветка')
  await page.locator('.tree .title').last().click()
  await expect(remove).toHaveCount(3)
  await remove.first().click()
  await expect(page.locator('#notice')).toContainText('исходную ветку')
  await page.setViewportSize({ width: 360, height: 720 })
  await remove.last().click()
  await expect(page.locator('#caption')).toContainText('Ветка сохранится')
  await page.click('#apply')
  await expect(remove).toHaveCount(2)
  await expect(page.locator('#fork')).toBeVisible()
  await ask(page, 'Новый вопрос')
  await saved(page)
  expect(app.read(id).turns.map((t: { branch: string }) => t.branch)).toEqual(['root', 'root', 'child'])
  expect(JSON.stringify(app.calls.at(-1)!.messages)).not.toContain('Удаляемый тест')
})

test('delete one exchange refuses a stale confirmation before removing the last pair', async ({
  page,
  app,
}) => {
  const id = app.seed(1)
  await enter(page, app.url)
  await page.click('.tree .title')
  await expect(page.locator('.delete-turn')).toBeVisible()
  await page.fill('#input', 'Новый черновик')
  await page.click('.delete-turn')
  await expect(page.locator('#apply')).toHaveText('Удалить беседу')
  const chat = app.read(id)
  chat.notes.push({ ...chat.notes[0], id: 'later' })
  app.save(chat)
  await page.click('#apply')
  await expect(page.locator('#feedback')).toContainText('изменились')
  expect(app.count()).toBe(1)
  await page.click('#cancel')
  await page.click('.tree .title')
  await expect(page.locator('#input')).toHaveValue('Новый черновик')
  await page.click('.delete-turn')
  await expect(page.locator('#caption')).toContainText('выделения (2)')
  await page.click('#apply')
  await expect(page.locator('#empty')).toBeVisible()
  await expect(page.locator('.tree')).toHaveCount(0)
  expect(app.count()).toBe(0)
  await expect(page.locator('#input')).toHaveValue('Новый черновик')
})

test('five persistent palettes, models, chart controls and settings', async ({ page, app }) => {
  await enter(page, app.url)
  await expect(page.locator('#history #swatches, #history #textLevel, #history #theme')).toHaveCount(0)
  await page.click('#settings')
  await expect(page.locator('#swatches button')).toHaveCount(5)
  for (const name of ['green', 'oled', 'light', 'matrix', 'graphite']) {
    await page.locator('#swatches [data-theme="' + name + '"]').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', name)
    await expect(page.locator('#swatches [aria-pressed="true"]')).toHaveAttribute('data-theme', name)
  }
  await expect.poll(() => page.evaluate(() => localStorage.getItem('kepos.native.theme'))).toBe('graphite')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'graphite')
  await page.route('**/settings', (route) =>
    route.fulfill({
      json: {
        roots: ['~/models'],
        defaults: ['~/Documents/models'],
        missing: [],
        models: [],
        ollama: '~/.ollama/models',
      },
    }),
  )
  await page.click('#settings')
  await page.getByRole('button', { name: 'Модели', exact: true }).click()
  await expect(page.locator('#roots')).toHaveValue('~/models')
  await page.click('#defaults')
  await page.getByRole('button', { name: 'Оформление' }).click()
  await page.getByRole('button', { name: 'Модели', exact: true }).click()
  await expect(page.locator('#roots')).toHaveValue('~/Documents/models')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Графики', exact: true })).toHaveCount(0)
  const math = new URL(app.url)
  math.searchParams.set('view', 'math')
  await page.goto(math.href)
  await expect(page.locator('#math')).toBeVisible()
  await page.selectOption('#mode', 'slope')
  await page.locator('[data-fn="x^2"]').click()
  await expect(page.locator('#readout')).toContainText('1.3')
  await page.selectOption('#mode', 'integral')
  await expect(page.locator('#readout')).toContainText('∫')
  await page.selectOption('#mode', 'field')
  await expect(page.locator('#readout')).toContainText('div')
  await page.selectOption('#mode', 'yang')
  await expect(page.locator('#readout')).toContainText('0.866')
  await page.click('#askGraph')
  await expect(page.locator('#input')).toHaveValue(/SU\(2\)/)
  expect(app.calls).toHaveLength(0)
})

test('select a quote, send a fork once, retain drafts, rename and remove', async ({ page, app }) => {
  await enter(page, app.url)
  await ask(page, 'Как работает Modbus?')
  await expect(page.locator('table td')).toHaveCount(2)
  await saved(page)
  await expect(page.locator('.answer .content')).toContainText('-12 В')
  await page.click('.plot-button')
  await expect(page.locator('#expression')).toHaveValue('x^2')
  await page.keyboard.press('Escape')
  await expect(page.locator('.answer .content details')).toHaveCount(1)
  await page.fill('#input', 'Мой черновик')
  await chooseMode(page)
  await options(page)
  await page.selectOption('#model', 'ollama:local')
  await select(page, '.answer strong')
  await page.click('#forkHere')
  await page.fill('#value', 'Чем отличаются RS-232 и RS-485?')
  await page.press('#value', 'Enter')
  await expect(page.locator('.tree')).toHaveCount(2)
  await saved(page)
  expect(app.calls).toHaveLength(2)
  await expect(page.locator('.turn-picker')).toHaveAttribute('data-mode', 'chat')
  expect(app.calls[1].request).toContain('«Интерфейс»')
  expect(app.calls[1].model).toBe('ollama:local')
  await expect(page.locator('.origin strong')).not.toBeEmpty()
  await page.locator('.tree.active .menu').click()
  await page.fill('#value', 'Линии связи')
  await page.click('#apply')
  await expect(page.locator('.origin strong')).toHaveText('Линии связи')
  await page.locator('.tree .title').first().click()
  await expect(page.locator('#input')).toHaveValue('Мой черновик')
  await expect(page.locator('.turn-picker')).toHaveAttribute('data-mode', 'agent')
  await expect(page.locator('article.answer')).toHaveCount(1)
  await page.locator('.tree.active .menu').click()
  await page.click('#remove')
  await page.click('#apply')
  await expect(page.locator('.tree')).toHaveCount(0)
  await expect(page.locator('article')).toHaveCount(0)
  expect(app.count()).toBe(0)
})

test('site sources survive reload and local agent rejects private addresses before inference', async ({
  page,
  app,
}) => {
  const id = randomUUID()
  app.save({
    id,
    title: 'Проверка сайта',
    createdAt: Date.now(),
    branches: [],
    notes: [],
    turns: [
      {
        id: 't0',
        branch: 'root',
        question: '/site https://example.org/ Найди цены',
        answer:
          '500 ₽ [2]\n\n**Просмотренные страницы**\n[1] https://example.org/\n[2] https://example.org/prices',
        model: 'ollama:fixture',
        execution: { mode: 'agent', operation: 'site', outcome: 'completed' },
      },
    ],
  })
  await enter(page, app.url)
  await page.getByText('Проверка сайта', { exact: true }).first().click()
  const links = page.locator('.site-sources a')
  await expect(links).toHaveCount(2)
  await page.reload()
  await expect(links.last()).toHaveAttribute('href', 'https://example.org/prices')
  await expect(links.last()).toHaveAttribute('rel', 'noopener noreferrer')
  await chooseMode(page)
  await ask(page, '/site http://127.0.0.1/ Найди цены')
  await expect(page.locator('.answer .content').last()).toContainText('публичную ссылку')
  expect(app.calls).toHaveLength(0)
})

test('a saved site download opens only the fixed folder and private downloads never start', async ({
  page,
  app,
}) => {
  const id = randomUUID()
  app.save({
    id,
    title: 'Полученный отчёт',
    createdAt: Date.now(),
    branches: [],
    notes: [],
    turns: [
      {
        id: 't0',
        branch: 'root',
        question: 'Скачай PDF с https://example.org/',
        answer:
          '**Файл скачан** · 128 байт\n\n`~/Downloads/Kepos/report-aaaabbbbcccc.pdf`\n\n**Просмотренные страницы**\n[1] https://example.org/report.pdf',
        model: 'ollama:fixture',
        execution: { mode: 'agent', operation: 'site', outcome: 'completed' },
      },
    ],
  })
  await enter(page, app.url)
  await page.getByText('Полученный отчёт', { exact: true }).first().click()
  await expect(page.getByRole('button', { name: 'Показать загрузки' })).toBeVisible()
  await page.reload()
  const opened: unknown[] = []
  await page.route('**/files', async (route) => {
    opened.push(route.request().postDataJSON())
    await route.fulfill({ json: {} })
  })
  await page.getByRole('button', { name: 'Показать загрузки' }).click()
  await expect.poll(() => opened).toEqual([{ action: 'showDownloads', id, branch: 'root' }])
  await chooseMode(page)
  await ask(page, '/download https://127.0.0.1/test.txt')
  await expect(page.locator('.answer .content').last()).toContainText('публичную ссылку')
  await expect(page.getByRole('button', { name: 'Показать загрузки' })).toHaveCount(1)
  expect(app.calls).toHaveLength(0)
})

test('a project overview follows a local read-only grant in the same agent branch', async ({ page, app }) => {
  mkdirSync(app.dir + '/example/src', { recursive: true })
  writeFileSync(app.dir + '/example/Cargo.toml', '[package]')
  writeFileSync(app.dir + '/example/src/main.rs', 'fn distinct_entry(){}')
  await enter(page, app.url)
  await chooseMode(page)
  await page.fill('#input', 'а теперь видишь проект?\n~/example')
  await expect(page.locator('.turn-scope')).toHaveCount(0)
  await page.press('#input', 'Enter')
  await expect(page.locator('.answer .execution-result')).toContainText('Обзор проекта')
  await expect(page.locator('.answer .content')).toContainText('src/main.rs')
  await ask(page, 'просто изучи проект')
  await expect(page.locator('.answer .execution-result')).toHaveCount(2)
  await expect(page.locator('.answer .content').last()).toContainText('только чтение')
  expect(app.calls.at(-1)?.messages.at(-1)?.content).toContain('distinct_entry')
  await page.reload()
  await expect(page.locator('.answer .execution-result').last()).toContainText('Обзор проекта')
  await expect(page.locator('#feed')).not.toContainText('distinct_entry')
})

for (const existing of [false, true]) {
  test(`reload during model checks restores a ${existing ? 'saved' : 'new'} chat question without replay`, async ({
    page,
    app,
  }) => {
    const id = app.seed(1, 'История')
    await enter(page, app.url)
    if (existing) {
      await page.getByText('История', { exact: true }).first().click()
      await expect(page.locator('article.user')).toHaveCount(1)
    }
    let attempts = 0
    await page.route('**/send', (route) => {
      attempts++
      if (attempts > 1) return route.continue()
      // Simulate a model load before the server has sent even the headers.
    })
    const prompt = 'Сохрани перенос строки\n' + 'важный фрагмент '.repeat(130).trim()
    await ask(page, prompt)
    await expect.poll(() => attempts).toBe(1)
    const field = page.locator('#input')
    await expect(field).toHaveValue('')
    await expect(page.locator('article.user .content').last()).toHaveText(prompt)
    await expect(page.getByRole('status', { name: 'Проверяю модель…' })).toBeVisible()
    await page.reload()
    await expect(field).toHaveValue(prompt)
    await expect(page.locator('#notice')).toContainText('Восстановлен текст запроса')
    await expect(page.locator('article.user')).toHaveCount(existing ? 1 : 0)
    expect(attempts).toBe(1)
    if (existing) expect(page.url()).toContain(id)
    await field.press('Enter')
    await expect(page.locator('article.user .content').last()).toHaveText(prompt)
    await expect(page.locator('article.answer .content').last()).toHaveAttribute(
      'data-at',
      /^(?!pending|unsaved).+/,
    )
    expect(attempts).toBe(2)
    expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain('важный фрагмент')
    await page.reload()
    await expect(field).toHaveValue('')
    await expect(page.locator('article.user')).toHaveCount(existing ? 2 : 1)
  })
}

test('stopping before headers restores the question even without storage', async ({ page, app }) => {
  await enter(page, app.url)
  await page.evaluate(() => {
    const save = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('kepos.unconfirmed.')) throw new DOMException('Full', 'QuotaExceededError')
      save.call(this, key, value)
    }
  })
  await page.route('**/send', () => {})
  await ask(page, 'Длинный вопрос')
  await expect(page.locator('#notice')).toContainText('Не перезагружайте вкладку')
  await expect(page.locator('article.user .content')).toHaveText('Длинный вопрос')
  await page.getByRole('button', { name: 'Стоп', exact: true }).click()
  await expect(page.locator('#input')).toHaveValue('Длинный вопрос')
  await expect(page.locator('article.answer')).toContainText('[не сохранено]')
  await expect(page.locator('#notice')).toContainText('Генерация остановлена.')
  expect(app.count()).toBe(0)
})

test('a failed model check leaves the submitted text visible alongside a newer draft', async ({
  page,
  app,
}) => {
  await enter(page, app.url)
  const pending = page.waitForRequest('**/send')
  let release!: () => void
  const gate = new Promise<void>((done) => {
    release = done
  })
  await page.route('**/send', async (route) => {
    await gate
    await route.abort()
  })
  await ask(page, 'Сложный вопрос')
  await pending
  await page.fill('#input', 'Следующий вопрос')
  release()
  await expect(page.locator('article.answer')).toContainText('[не сохранено]')
  await expect(page.locator('article.user .content')).toHaveText('Сложный вопрос')
  await expect(page.locator('#input')).toHaveValue('Следующий вопрос')
  expect(app.count()).toBe(0)
})

for (const temporary of [false, true]) {
  test(`streaming follows live text at the bottom of a ${temporary ? 'temporary' : 'saved'} chat`, async ({
    page,
    app,
  }) => {
    await enter(page, app.url)
    const feed = page.locator(temporary ? '.temporary-log' : '#feed')
    if (temporary) {
      await page.click('#openTemporary')
      await page.getByLabel('Временное сообщение').fill('Поток')
      await page.getByLabel('Отправить без сохранения').click()
    } else await ask(page, 'Поток')
    const waiting = feed.getByRole('status', { name: 'Модель готовит ответ…' })
    await expect(waiting).toBeVisible()
    if (temporary) expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain('Поток')
    const content = feed.locator('.answer .content')
    await expect(content).toHaveText('')
    app.chunk('Первая часть')
    await expect(content).toHaveText('Первая часть')
    await expect(feed.locator('.thinking-text')).toHaveCount(0)
    await expect(waiting).toHaveCount(0)
    await expect(feed.locator('.stream-caret')).toBeVisible()
    const gap = () => feed.evaluate((node) => node.scrollHeight - node.clientHeight - node.scrollTop)
    app.chunk('\nСтрока'.repeat(60))
    await expect.poll(() => feed.evaluate((node) => node.scrollTop)).toBeGreaterThan(0)
    await expect.poll(gap).toBeLessThanOrEqual(2)
    await feed.evaluate((node) => (node.scrollTop = 42))
    app.chunk('\nЕщё текст'.repeat(10))
    await expect(content).toContainText('Ещё текст')
    expect(await feed.evaluate((node) => node.scrollTop)).toBe(42)
    await feed.evaluate((node) => (node.scrollTop = node.scrollHeight))
    app.chunk('\nКонец'.repeat(10))
    await expect(content).toContainText('Конец')
    await expect.poll(gap).toBeLessThanOrEqual(2)
    app.chunk('\nПоследняя строка'.repeat(4))
    app.end()
    await expect(feed.locator('.stream-caret')).toHaveCount(0)
    await expect(content).toContainText('Последняя строка')
    await expect.poll(gap).toBeLessThanOrEqual(2)
    expect(app.count()).toBe(temporary ? 0 : 1)
  })
}

test(
  'live model thinking stays separate from the answer, clipboard, context and history',
  { tag: '@sensors' },
  async ({ page, app }) => {
    await enter(page, app.url)
    await options(page)
    await page.getByRole('button', { name: 'Обдумать', exact: true }).click()
    await page.keyboard.press('Escape')
    await expect(page.locator('.options-toggle')).toContainText('Обдумать')
    await ask(page, 'Поток')
    const content = page.locator('.answer .content')
    const details = page.locator('.answer details.thinking')
    const summary = details.locator('summary')
    await expect(content).toHaveAttribute('data-at', 'pending')
    app.think('Проверяю формат ')
    await expect(summary).toContainText('Размышляю…')
    await expect(details).not.toHaveAttribute('open')
    await expect(page.locator('.answer .content + .thinking + .answer-energy')).toBeVisible()
    await summary.click()
    const trace = 'Проверяю формат **данных** <img src=x>'
    app.think('**данных** <img src=x>')
    const modelText = details.locator('.thinking-text')
    await expect(modelText).toBeVisible()
    await expect(modelText).toHaveText(trace)
    await expect(modelText.locator('img, strong')).toHaveCount(0)
    await expect(content).toHaveText('')
    app.chunk('**Готово**')
    await expect(content).toHaveText('Готово')
    await expect(summary).toContainText('Размышления модели')
    app.end()
    await saved(page)
    await expect(details).toHaveJSProperty('open', true)
    await expect(summary).toContainText('Размышления модели')
    await expect(details).toContainText(trace)
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
    await page.getByRole('button', { name: 'Скопировать весь ответ' }).click()
    await expect(page.getByLabel('Весь ответ в Markdown')).toHaveValue('**Готово**')
    await page.keyboard.press('Escape')
    const id = new URL(page.url()).searchParams.get('chat')!
    expect(JSON.stringify(app.read(id))).not.toContain('Проверяю формат')
    await ask(page, 'Следующий вопрос')
    await saved(page)
    expect(JSON.stringify(app.calls.at(-1)!.messages)).not.toContain('Проверяю формат')
    await page.reload()
    await page.click('.tree .title')
    await expect(content.first()).toHaveText('Готово')
    await expect(details).toHaveCount(0)
  },
)

test('ordinary replies start instantly regardless of agent plan and length', async ({ page, app }) => {
  await enter(page, app.url)
  await options(page)
  const instant = page.getByRole('button', { name: 'Сразу', exact: true })
  const think = page.getByRole('button', { name: 'Обдумать', exact: true })
  await expect(instant).toHaveAttribute('aria-pressed', 'true')
  await think.click()
  await page.getByRole('slider', { name: 'Длина ответа' }).press('ArrowRight')
  await expect(think).toBeDisabled()
  await expect(page.locator('#reasoning-hint')).toContainText('1024')
  await page.getByRole('slider', { name: 'Длина ответа' }).press('End')
  await expect(think).toBeEnabled()
  await expect(instant).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await page.click('#settings')
  await page.locator('#preferences .agent-tab').click()
  await expect(page.getByRole('checkbox', { name: 'Краткий план агента' })).toBeChecked()
  await page.keyboard.press('Escape')
  const response = page.waitForResponse('**/send')
  await ask(page, 'Поток')
  await expect(page.locator('.answer .content')).toHaveAttribute('data-at', 'pending')
  app.think('Скрытый фрагмент')
  app.chunk('Ответ без размышлений')
  app.end()
  await saved(page)
  const result = await response
  expect(result.request().postDataJSON().replyThinking).toBe(false)
  expect(await result.text()).not.toContain('Скрытый фрагмент')
  await expect(page.locator('.answer .content')).toHaveText('Ответ без размышлений')
  await expect(page.locator('.thinking-text')).toHaveCount(0)
})

test('streaming selection, queued private annotations and nested replies', async ({ page, app }) => {
  await enter(page, app.url)
  await ask(page, 'Поток')
  await expect(page.locator('[data-at=pending]')).toHaveCount(2)
  app.chunk('Между **внешним')
  await expect(page.locator('.answer strong')).toHaveText('внешним')
  await select(page, '.answer strong')
  app.chunk(' порядком*')
  await expect(page.locator('.answer strong')).toHaveText('внешним порядком')
  expect(await page.evaluate(() => getSelection()?.toString())).toBe('внешним')
  app.chunk('* и **хаосом**')
  await expect(page.locator('.answer strong')).toHaveCount(2)
  expect(await page.evaluate(() => getSelection()?.toString())).toBe('внешним')
  await page.click('#annotate')
  await page.fill('#value', 'Личное')
  await page.click('#apply')
  await expect(page.locator('.draft')).toContainText('ПОСЛЕ ОТВЕТА')
  app.chunk('\n\n| A | B |\n|---|---|\n| 3 | 4 |\n\n<img src=x>')
  await expect(page.locator('td')).toHaveCount(2)
  await expect(page.locator('.answer img')).toHaveCount(0)
  app.end()
  await saved(page)
  await expect(page.locator('.draft')).toHaveCount(0)
  await page.getByText('Ответить', { exact: true }).click()
  await page.fill('#value', 'Первый ответ')
  await page.click('#apply')
  await expect(page.locator('.note .note')).toHaveCount(1)
  await page.reload()
  await page.click('.tree .title')
  await expect(page.locator('#count')).toHaveText('2')
  await ask(page, 'Проверка')
  await expect(page.locator('article.answer')).toHaveCount(2)
  expect(JSON.stringify(app.calls)).not.toContain('Личное')
})

test('abort restores the question and marks unsaved notes', async ({ page, app }) => {
  await enter(page, app.url)
  await ask(page, 'Поток')
  await expect(page.locator('[data-at=pending]')).toHaveCount(2)
  app.chunk('Незаконченная мысль')
  await expect(page.locator('.answer .content')).toHaveText('Незаконченная мысль')
  await page.locator('.answer .minor').first().click()
  await page.fill('#value', 'Не терять')
  await page.click('#apply')
  await expect(page.locator('.draft')).toBeVisible()
  await page.click('#send')
  await expect(page.locator('.stream-caret')).toHaveCount(0)
  await expect(page.locator('.draft')).toContainText('НЕ СОХРАНЕНО')
  await expect(page.locator('#input')).toHaveValue('Поток')
  await expect(page.locator('#notice')).toContainText('остановлена')
  await expect(page.locator('.tree')).toHaveCount(0)
})

test('memory auto choice keeps the chat draft unsent and never releases the running model', async ({
  page,
  app,
}) => {
  app.resident()
  await enter(page, app.url)
  await options(page)
  await expect(page.locator('#model option[value="ollama:fixture"]')).toContainText('в памяти')
  await page.selectOption('#model', 'ollama:local')
  await ask(page, 'Сохрани вопрос')
  await page.getByRole('button', { name: /Автовыбор/ }).click()
  await expect(page.locator('#ram')).not.toBeVisible()
  await expect(page.locator('#model')).toHaveValue('ollama:fixture')
  await expect(page.locator('#input')).toHaveValue('Сохрани вопрос')
  expect(app.releases).toHaveLength(0)
  expect(app.calls).toHaveLength(0)
})

test('temporary memory choice only changes the temporary picker', async ({ page, app }) => {
  app.resident('local')
  await enter(page, app.url)
  await page.click('#openTemporary')
  const input = page.getByLabel('Временное сообщение')
  await input.fill('Не отправляй дважды')
  await input.press('Enter')
  await page.getByRole('button', { name: /Автовыбор/ }).click()
  await expect(page.locator('#temporaryChat select')).toHaveValue('ollama:local')
  await expect(input).toHaveValue('Не отправляй дважды')
  await page.keyboard.press('Escape')
  await expect(page.locator('#model')).toHaveValue('ollama:fixture')
  expect(app.calls).toHaveLength(0)
})

test('memory refusal preserves the prompt, release requires confirmation', async ({ page, app }) => {
  app.resident()
  await enter(page, app.url)
  await options(page)
  await page.selectOption('#model', 'ollama:local')
  await ask(page, 'Без второй модели')
  await expect(page.locator('#memoryStatus')).toContainText('другая модель')
  await expect(page.locator('#input')).toHaveValue('Без второй модели')
  await page.click('#releaseAll')
  expect(app.releases).toHaveLength(0)
  await page.click('#cancel')
  await page.click('#releaseAll')
  await page.click('#apply')
  await expect(page.locator('#memoryStatus')).toContainText('выгружена')
  expect(app.releases).toEqual(['ollama:fixture'])
  expect(app.calls).toHaveLength(0)
})

test('200 questions, arbitrary jumps, highlights and history search', async ({ page, app }) => {
  for (let i = 0; i < 86; i++) app.seed(1, 'Проверка ' + i)
  app.seed(200)
  await enter(page, app.url)
  await expect(page.locator('.tree')).toHaveCount(60)
  await page.fill('#search', 'длинная')
  await expect(page.locator('.tree')).toHaveCount(1)
  await page.click('.title')
  await expect(page.locator('#map button')).toHaveCount(200)
  await expect(page.locator('article.answer')).toHaveCount(24)
  await expect(page.locator('article.user .content').last()).toContainText('199?')
  await page.locator('#map button').nth(83).hover()
  await expect(page.locator('#preview')).toContainText('83?')
  await page.locator('#map button').nth(83).click()
  await expect(page.locator('article.user[data-index="83"]')).toBeInViewport()
  await expect(page.locator('article.answer')).toHaveCount(24)
  await page.click('#notes')
  await page.click('.quote')
  await expect(page.locator('article.user[data-index="0"]')).toBeInViewport()
  expect(await page.evaluate(() => CSS.highlights.get('notes')?.size)).toBe(1)
  await page.click('#bottom')
  await expect(page.locator('article.answer').last()).toBeInViewport()
  await expect(page.locator('article.user .content').last()).toContainText('199?')
  await page.click('#earlier')
  await expect(page.locator('article.answer')).toHaveCount(48)
  expect(app.calls).toHaveLength(0)
})

test('streaming never chases scrolling, fork waits for its source and can be cancelled', async ({
  page,
  app,
}) => {
  app.seed(34)
  await enter(page, app.url)
  await page.click('.title')
  await expect(page.locator('#map button')).toHaveCount(34)
  await ask(page, 'Поток')
  await expect(page.locator('[data-at=pending]')).toHaveCount(2)
  app.chunk('**Интерфейсы**')
  await expect(page.locator('.answer strong').last()).toHaveText('Интерфейсы')
  const feed = page.locator('#feed')
  await feed.evaluate((node) => {
    node.scrollTop = 123
  })
  app.chunk('\n\n' + 'Длинное сообщение. '.repeat(200))
  await expect(page.locator('.answer .content').last()).toContainText('Длинное сообщение')
  expect(await feed.evaluate((node) => node.scrollTop)).toBe(123)
  await page.locator('.answer .minor').last().click()
  await page.fill('#value', 'Не отправлять')
  await page.click('#apply')
  await expect(page.locator('#feedback')).toContainText('после окончания')
  await page.click('#cancel')
  await page.locator('.answer .minor').last().click()
  await page.fill('#value', 'Что значит интерфейс?')
  await page.click('#apply')
  await expect(page.locator('#feedback')).toContainText('после окончания')
  expect(app.calls).toHaveLength(1)
  app.end()
  await expect(page.locator('.tree')).toHaveCount(2)
  await saved(page)
  expect(app.calls).toHaveLength(2)
  expect(app.calls[1].request).toContain('Что значит интерфейс?')
  expect(JSON.stringify(app.calls)).not.toContain('Не отправлять')
})

test('guest joins deliberately, has an isolated mobile chat and can clear it', async ({
  page,
  app,
  browser,
}) => {
  app.resident('local')
  app.seed(1, 'Личное владельца')
  await enter(page, app.url)
  await page.click('#invite')
  await page.selectOption('#shareModel', 'ollama:local')
  await page.click('#issue')
  await expect(page.locator('#inviteURL')).toBeVisible()
  const url = await page.inputValue('#inviteURL')
  const guest = await browser.newPage({ viewport: { width: 375, height: 770 } })
  try {
    await guest.goto(url)
    await expect(guest.locator('#join')).toBeVisible()
    expect(new URL(guest.url()).hash).toBe('')
    await expect(guest.locator('#history,#settings,#model,#notes,#graphs')).toHaveCount(0)
    await expect(guest.locator('body')).not.toContainText('Личное владельца')
    await guest.getByLabel('Язык интерфейса').selectOption('zh-CN')
    await expect(guest.locator('html')).toHaveAttribute('lang', 'zh-CN')
    await expect(guest.locator('#join')).toHaveText('开始对话')
    await guest.getByLabel('界面语言').selectOption('ru')
    await guest.click('#join')
    await expect(guest.locator('#label')).toBeVisible()
    const slider = guest.getByRole('slider', { name: 'Длина ответа' })
    const limit = guest.getByLabel('Лимит токенов')
    await expect(limit).toHaveValue('2048')
    await slider.press('End')
    await expect(limit).toHaveValue('2048')
    await limit.fill('4096')
    await expect(limit).toHaveValue('2048')
    await slider.press('Home')
    await slider.press('ArrowRight')
    await expect(limit).toHaveValue('256')
    await ask(guest, 'Гостевой вопрос')
    await expect(guest.locator('.answer strong')).toHaveText('Интерфейс')
    await expect(guest.locator('iframe,.plot-button')).toHaveCount(0)
    await guest.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
    await guest.getByRole('button', { name: 'Скопировать весь ответ' }).click()
    await expect(guest.getByLabel('Весь ответ в Markdown')).toHaveValue(/^\*\*Интерфейс\*\*/)
    await guest.keyboard.press('Escape')
    await guest.reload()
    await expect(guest.getByLabel('Длина ответа')).toHaveValue('0')
    await expect(guest.locator('.user .content')).toHaveText('Гостевой вопрос')
    expect(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    guest.once('dialog', (dialog) => dialog.accept())
    await guest.click('#reset')
    await expect(guest.locator('.user')).toHaveCount(0)
    await guest.reload()
    await expect(guest.locator('h1')).toHaveText('Что обсудим?')
    await page.click('#revoke')
    await expect(page.locator('#inviteURL')).toHaveCount(0)
    await expect(page.locator('.tree')).toHaveCount(1)
  } finally {
    await guest.close()
  }
})

test('mobile navigation, model errors, compatibility with a second tab', async ({ page, app }) => {
  app.seed(1)
  await page.setViewportSize({ width: 360, height: 740 })
  await enter(page, app.url)
  await expect(page.locator('#history')).not.toBeVisible()
  await page.click('#showHistory')
  await page.click('.title')
  await expect(page.locator('#history')).not.toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await ask(page, 'Ошибка')
  await expect(page.locator('#notice')).toContainText('Ответ прерван')
  await expect(page.locator('#input')).toHaveValue('Ошибка')
  const second = await page.context().newPage()
  try {
    await enter(second, app.url)
    await second.click('.menu')
    await second.click('#remove')
    await second.click('#apply')
    await expect(second.locator('.tree')).toHaveCount(0)
    await options(page)
    await page.click('#refresh')
    await expect(page.locator('#notice')).toContainText('удалена')
    await expect(page.locator('.content')).toHaveCount(0)
  } finally {
    await second.close()
  }
})

base('personal mode requires pairing, restores a tab and can lock it again', async ({ page }) => {
  const app = await start(true)
  try {
    const id = app.seed(1, 'Личный чат')
    await page.setExtraHTTPHeaders({
      'Tailscale-User-Login': 'owner@example.invalid',
      'X-Forwarded-Host': 'home.example.ts.net:8787',
      'X-Forwarded-Proto': 'https',
    })
    await page.goto(app.url + '?chat=' + id + '&branch=root&turn=t0&side=answer')
    await expect(page.locator('#pairing')).toBeVisible()
    await expect(page.locator('#history')).toHaveCount(0)
    const code = app.pairing!
    await page.fill('#pairCode', code === '000000000000' ? '111111111111' : '000000000000')
    await page.press('#pairCode', 'Enter')
    await expect(page.locator('#pairing [role=status]')).toContainText('Проверьте код')
    await page.fill('#pairCode', code.match(/.{4}/g)!.join(' '))
    await page.press('#pairCode', 'Enter')
    await expect(page.getByText('Личный чат')).toBeVisible()
    await expect(page.locator('#invite, .file-open, .write-code')).toHaveCount(0)
    await expect(page.locator('.answer .content')).toBeInViewport()
    expect(new URL(page.url()).searchParams.get('turn')).toBe('t0')
    await page.click('#openArtStream')
    const stream = page.locator('#artStream')
    await expect(stream.locator('h3')).toBeVisible()
    await stream.getByRole('button', { name: 'Сохранить' }).click()
    await expect(stream.getByRole('button', { name: 'В избранном' })).toBeVisible()
    await page.keyboard.press('Escape')
    expect(app.calls).toHaveLength(0)
    await page.click('#settings')
    await expect(page.locator('#preferences')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Агент', exact: true })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await options(page)
    await page.getByRole('button', { name: 'Обдумать', exact: true }).click()
    await page.keyboard.press('Escape')
    const send = page.waitForRequest('**/send')
    await ask(page, 'Создай файл ~/remote.py')
    await saved(page)
    expect((await send).postDataJSON()).not.toHaveProperty('agent')
    expect((await send).postDataJSON().replyThinking).toBe(true)
    expect(app.calls.at(-1)?.request).toBe('Создай файл ~/remote.py')
    await expect(page.locator('.file-chip, .write-code')).toHaveCount(0)
    await page.reload()
    await expect(page.getByText('Личный чат')).toBeVisible()
    await page.click('#remoteLock')
    await expect(page.locator('#pairCode')).toBeVisible()
    await expect(page.getByText('Личный чат')).toHaveCount(0)
  } finally {
    await app.stop()
  }
})

base(
  'Cloudflare Access cookie is retained for pairing, owner requests and restored sessions',
  async ({ page }) => {
    const app = await start('cloudflare')
    try {
      app.seed(1, 'Личный чат')
      await page
        .context()
        .addCookies([{ name: 'CF_Authorization', value: 'fixture', url: app.url, httpOnly: true }])
      await page.goto(app.url)
      await expect(page.locator('#pairing')).toContainText('Cloudflare Access')
      await expect(page.locator('#pairCode')).toHaveAttribute('autocomplete', 'off')
      await page.fill('#pairCode', app.pairing! + '1')
      await expect(page.locator('#pairing button')).toBeDisabled()
      await expect(page.locator('#pairing [role=status]')).toContainText('ровно 12 цифр')
      await page.fill('#pairCode', app.pairing === '111111111111' ? '000000000000' : '111111111111')
      await page.click('#pairing button')
      await expect(page.locator('#pairing [role=status]')).toContainText('Проверьте код Kepos')
      await expect(page.locator('#pairCode')).toHaveValue('')
      await page.route('**/pair', (route) => route.fulfill({ status: 403, body: 'Access denied' }), {
        times: 1,
      })
      await page.fill('#pairCode', app.pairing!)
      await page.click('#pairing button')
      await expect(page.locator('#pairing [role=status]')).toContainText('снова войдите через Cloudflare')
      await page.fill('#pairCode', app.pairing!.match(/.{4}/g)!.join(' '))
      await page.press('#pairCode', 'Enter')
      await expect(page.getByText('Личный чат')).toBeVisible()
      await expect(page.locator('footer')).toContainText('Cloudflare Access')
      await page.reload()
      await expect(page.getByText('Личный чат')).toBeVisible()
      await page.context().clearCookies()
      expect((await page.goto(app.url))?.status()).toBe(403)
      await expect(page.getByText('Личный чат')).toHaveCount(0)
    } finally {
      await app.stop()
    }
  },
)

test('conversation graph follows a fork across chats and keeps drafts in the original branch', async ({
  page,
  app,
}) => {
  await enter(page, app.url)
  await expect(page.locator('#openMap')).toHaveCount(0)
  await ask(page, 'Что такое Modbus?')
  await saved(page)
  await ask(page, 'Как устроен запрос?')
  await saved(page)
  await page.fill('#input', 'Продолжить позже')
  await page.click('#openMap')
  const cards = page.locator('.react-flow .map-step')
  const edges = page.locator('.react-flow__edge')
  await expect(cards).toHaveCount(2)
  await expect(
    page.locator('.map-viewport .react-flow__attribution, .map-viewport a[href*="reactflow.dev"]'),
  ).toHaveCount(0)
  await expect(edges).toHaveCount(1)
  await cards.filter({ hasText: 'Что такое' }).click()
  await expect(page.locator('.map-reader strong')).toHaveText('Интерфейс')
  await page.getByRole('button', { name: 'Создать ветку' }).click()
  await expect(page.locator('#snippet')).toHaveText('Что такое Modbus?')
  await page.fill('#value', 'Как работает RS-485?')
  await page.press('#value', 'Enter')
  await expect(page.locator('.tree')).toHaveCount(2)
  await saved(page)
  expect(app.calls).toHaveLength(3)
  expect(JSON.stringify(app.calls[2].messages)).not.toContain('Как устроен запрос?')
  await page.click('#openMap')
  await expect(cards).toHaveCount(3)
  await expect(edges).toHaveCount(2)
  const child = cards.filter({ hasText: 'Как работает' })
  const main = cards.filter({ hasText: 'Как устроен' })
  const a = await child.boundingBox(),
    b = await main.boundingBox()
  expect(a!.x).toBeGreaterThan(b!.x)
  expect(a!.y).toBeCloseTo(b!.y, 0)
  await page.getByRole('button', { name: 'Уменьшить' }).click()
  await expect(page.locator('.map-tools')).toContainText('83%')
  await main.dblclick()
  await expect(page.locator('#input')).toHaveValue('Продолжить позже')
  await page.click('#openMap')
  await expect(main).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.map-tools')).toContainText('83%')
  await child.click()
  await expect(page.locator('.map-reader blockquote')).toHaveText('Что такое Modbus?')
  await page.getByRole('button', { name: 'Создать ветку' }).click()
  await page.fill('#value', 'Какие бывают помехи?')
  await page.press('#value', 'Enter')
  await expect(page.locator('.tree')).toHaveCount(3)
  await saved(page)
  expect(app.calls).toHaveLength(4)
  expect(JSON.stringify(app.calls[3].messages)).not.toContain('Как устроен запрос?')
  await page.click('#openMap')
  await expect(cards).toHaveCount(4)
  await expect(edges).toHaveCount(3)
  await page.getByRole('button', { name: 'Уменьшить' }).click()
  await expect(page.locator('.map-tools')).not.toContainText('100%')
  await page.getByText('Вся карта', { exact: true }).click()
  await main.click()
  await page.getByText('Открыть в чате', { exact: false }).click()
  await expect(page.locator('#input')).toHaveValue('Продолжить позже')
  await expect(page.locator('article.user').last()).toContainText('Как устроен запрос?')
})

test('conversation graph opens near the current question and jumps across pages on mobile', async ({
  page,
  app,
}) => {
  app.seed(135)
  await enter(page, app.url)
  await page.click('.tree .title')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.click('#openMap')
  const here = page.locator('.map-step[aria-current=step]')
  await expect(here).toBeInViewport()
  await expect(here).toContainText('датчика 134?')
  await page.getByText('Вся карта', { exact: true }).click()
  const first = page.locator('.map-step').filter({ hasText: 'датчика 0?' })
  await expect(first).toBeInViewport()
  await page.selectOption('.map-jump', 't0')
  await page.getByText('К вопросу', { exact: true }).click()
  await expect(first).toBeInViewport()
  await expect(page.locator('.map-reader h3')).toContainText('датчика 0?')
  await page.locator('.map-actions .primary').click()
  await expect(page.locator('article.user').first()).toContainText('датчика 0?')
  await expect(page.locator('article.user').first()).toBeInViewport()
})

test('resumes map pan and zoom per conversation after reading elsewhere in the chat', async ({
  page,
  app,
}) => {
  app.seed(24, 'Первая беседа')
  app.seed(4, 'Вторая беседа')
  await enter(page, app.url)
  await page.setViewportSize({ width: 1340, height: 580 })
  const first = page.locator('.tree .title').filter({ hasText: 'Первая' })
  await first.click()
  await page.click('#openMap')
  await page.selectOption('.map-jump', 't8')
  await page.getByRole('button', { name: 'Увеличить' }).click()
  await expect(page.locator('.map-tools')).toContainText('120%')
  const box = (await page.locator('.map-viewport').boundingBox())!
  await page.mouse.move(box.x + 30, box.y + 120)
  await page.mouse.down()
  await page.mouse.move(box.x + 115, box.y + 180, { steps: 5 })
  await page.mouse.up()
  const canvas = page.locator('.react-flow__viewport')
  const transform = await canvas.evaluate((el) => el.style.transform)
  const reader = page.locator('.map-reader')
  await reader.evaluate((el) => el.scrollTo(0, 55))
  await expect.poll(() => reader.evaluate((el) => el.scrollTop)).toBe(55)
  await page.click('.map-actions .primary')
  await expect(page.locator('article.user[data-index="8"]')).toBeInViewport()
  await page.locator('#map button').nth(18).click()
  await page.click('#openMap')
  await expect(page.locator('.map-jump')).toHaveValue('t8')
  await expect.poll(() => canvas.evaluate((el) => el.style.transform)).toBe(transform)
  await expect.poll(() => reader.evaluate((el) => el.scrollTop)).toBe(55)
  await page.keyboard.press('Escape')
  await page.locator('.tree .title').filter({ hasText: 'Вторая' }).click()
  await page.click('#openMap')
  await expect(page.locator('.map-reader h3')).toContainText('датчика 3?')
  await page.keyboard.press('Escape')
  await first.click()
  await page.click('#openMap')
  await expect(page.locator('.map-jump')).toHaveValue('t8')
  await expect.poll(() => canvas.evaluate((el) => el.style.transform)).toBe(transform)
})

test('resumes map at the pinned thought and exact 3D camera without pinning hover', async ({ page, app }) => {
  app.seed(8)
  await enter(page, app.url)
  await page.click('.tree .title')
  await page.click('#openMap')
  await page.getByRole('button', { name: 'Дерево 3D' }).click()
  const note = page.locator('.tree-idea[data-kind=note]')
  await note.locator('.idea-target').click()
  await page.getByRole('button', { name: 'Увеличить' }).click()
  const box = (await page.locator('.tree-view > svg').boundingBox())!
  for (const pan of [false, true]) {
    if (pan) await page.keyboard.down('Shift')
    await page.mouse.move(box.x + 40, box.y + 120)
    await page.mouse.down()
    await page.mouse.move(box.x + 140, box.y + 155, { steps: 6 })
    await page.mouse.up()
    if (pan) await page.keyboard.up('Shift')
  }
  const ground = page.locator('.tree-ground path').first()
  const camera = await ground.getAttribute('d')
  await page.getByRole('button', { name: /К источнику/ }).click()
  await expect(page.locator('article.answer').first()).toBeInViewport()
  await page.click('#openMap')
  await expect(note).toHaveAttribute('aria-pressed', 'true')
  await expect(ground).toHaveAttribute('d', camera!)
  await expect(page.locator('.tree-actions')).toContainText('130%')
  await page.locator('.tree-leaf .leaf-target').nth(4).hover()
  await expect(page.locator('.map-reader h3')).toContainText('датчика 4?')
  await page.keyboard.press('Escape')
  await page.click('#openMap')
  await expect(page.locator('.idea-row[aria-pressed=true]')).toContainText('К началу')
  await expect(ground).toHaveAttribute('d', camera!)
})

test('3D tree rotates, zooms, selects a question and retains it across layouts', async ({ page, app }) => {
  app.seed(8)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await enter(page, app.url)
  await page.click('.tree .title')
  await page.click('#openMap')
  const tree = page.getByRole('button', { name: 'Дерево 3D' })
  await tree.click()
  const leaves = page.locator('.tree-leaf[transform]')
  await expect(leaves).toHaveCount(8)
  await expect(page.locator('.tree-lines path')).toHaveCount(8)
  await expect(page.locator('.tree-lines [data-fork]')).toHaveCount(0)
  const initial = await leaves.first().getAttribute('transform')
  const surface = page.locator('.tree-view > svg')
  const box = (await surface.boundingBox())!
  await page.mouse.move(box.x + 60, box.y + 100)
  await page.mouse.down()
  await page.mouse.move(box.x + 260, box.y + 130, { steps: 6 })
  await page.mouse.up()
  await expect(leaves.first()).not.toHaveAttribute('transform', initial!)
  await page.getByRole('button', { name: 'Увеличить' }).click()
  await expect(page.locator('.tree-actions')).toContainText('130%')
  await page.getByRole('button', { name: 'Сбросить вид' }).click()
  await expect(leaves.first()).toHaveAttribute('transform', initial!)
  await leaves.nth(2).locator('.leaf-target').hover()
  await expect(page.locator('.tree-preview')).toContainText('датчика 2?')
  await leaves.nth(2).locator('.leaf-target').click()
  await expect(page.locator('.map-reader h3')).toContainText('датчика 2?')
  await page.getByRole('button', { name: 'Схема', exact: true }).click()
  await expect(page.locator('.map-step[aria-pressed=true]')).toContainText('датчика 2?')
  await tree.click()
  await expect(page.locator('.tree-leaf[aria-pressed=true]')).toHaveAttribute('aria-label', /датчика 2/)
  await page.getByRole('button', { name: 'Показать рост дерева' }).click()
  await expect(page.locator('.tree-lines path').first()).toBeVisible()
  await surface.press('ArrowRight')
  await expect(page.locator('.map-reader h3')).toContainText('датчика 3?')
  await page.getByRole('button', { name: 'Создать ветку' }).click()
  await expect(page.locator('#snippet')).toContainText('датчика 3?')
  await page.fill('#value', 'Как откалибровать?')
  await page.press('#value', 'Enter')
  await expect(page.locator('.tree')).toHaveCount(2)
  await saved(page)
  await page.click('#openMap')
  await tree.click()
  await expect(leaves).toHaveCount(9)
  await expect(page.locator('.tree-lines [data-fork]')).toHaveCount(1)
  await expect(page.locator('.tree-lines [data-branch=root]')).toHaveCount(8)
  await leaves.last().locator('.leaf-target').click()
  await expect(page.locator('.tree-lines .lit')).toHaveCount(5)
  await leaves.last().locator('.leaf-target').dblclick()
  await expect(page.locator('article.user').last()).toContainText('Как откалибровать?')
  await expect(page.locator('#conversationMap')).toHaveCount(0)
})

test('queue follow-ups during the first reply and continue the same chat in order', async ({
  page,
  app,
  context,
}) => {
  await enter(page, app.url)
  await ask(page, 'Поток')
  await expect(page.locator('[data-at=pending]')).toHaveCount(2)
  app.chunk('Контекст первого ответа')
  const field = page.locator('#input')
  const queue = page.getByRole('region', { name: 'Очередь вопросов' })
  await field.fill('Второй вопрос')
  await field.press('Control+Tab')
  await expect(field).toHaveValue('')
  await expect(queue.locator('summary')).toContainText('Второй вопрос')
  await field.fill('Убрать меня')
  await field.press('Control+Enter')
  await field.fill('Третий вопрос')
  await page.getByRole('button', { name: 'Добавить в очередь' }).click()
  await expect(field).toBeFocused()
  await expect(queue.locator('summary')).toContainText('В очереди · 3')
  await expect(page.locator('.answer .content')).toHaveText('Контекст первого ответа')
  await queue.locator('summary').click()
  await queue.getByRole('button', { name: 'Убрать вопрос 2 из очереди' }).click()
  await expect(queue.locator('li span')).toHaveText(['Второй вопрос', 'Третий вопрос'])
  await field.fill('Новый черновик')
  expect(app.calls).toHaveLength(1)
  const other = await context.newPage()
  await other.bringToFront()
  app.end()
  await expect.poll(() => app.calls.length).toBe(3)
  await page.bringToFront()
  await other.close()
  await saved(page)
  await expect(queue).toHaveCount(0)
  await expect(field).toHaveValue('Новый черновик')
  expect(app.count()).toBe(1)
  const id = new URL(page.url()).searchParams.get('chat')!
  expect(app.read(id).turns.map((t: { question: string }) => t.question)).toEqual([
    'Поток',
    'Второй вопрос',
    'Третий вопрос',
  ])
  expect(app.calls[1].messages.at(-2)?.content).toBe('Контекст первого ответа')
  expect(app.calls[2].messages.at(-3)?.content).toBe('Второй вопрос')
  expect(app.calls[2].messages.at(-2)?.content).toContain('**Интерфейс**')
  await page.reload()
  await expect(page.locator('article.answer')).toHaveCount(3)
})

test('stopping a reply pauses the queue until explicitly resumed on mobile', async ({ page, app }) => {
  await page.setViewportSize({ width: 360, height: 720 })
  await enter(page, app.url)
  await ask(page, 'Поток')
  await expect(page.locator('[data-at=pending]')).toHaveCount(2)
  app.chunk('Отменённая часть')
  const add = page.getByRole('button', { name: 'Добавить в очередь' })
  await expect(add).toBeInViewport({ ratio: 1 })
  for (const q of ['Продолжение', 'Финал']) {
    await page.fill('#input', q)
    await add.click()
  }
  await page.click('#send')
  const resume = page.getByRole('button', { name: 'Продолжить очередь' })
  await expect(resume).toBeVisible()
  await expect(page.locator('#input')).toHaveValue('Поток')
  expect(app.calls).toHaveLength(1)
  await resume.click()
  await expect(page.locator('article.answer')).toHaveCount(2)
  await saved(page)
  expect(app.calls.map((c) => c.request)).toEqual(['Поток', 'Продолжение', 'Финал'])
  expect(JSON.stringify(app.calls[2].messages)).not.toContain('Отменённая часть')
  await expect(page.locator('#input')).toHaveValue('Поток')
})

test('queued file edits use the receipt from the preceding task', async ({ page, app }) => {
  await enter(page, app.url)
  await ask(page, 'Поток')
  await expect(page.locator('[data-at=pending]')).toHaveCount(2)
  app.chunk('Начало')
  await chooseMode(page)
  for (const q of ['Создай скрипт ~/program.py без запуска', 'Доработай программу без запуска']) {
    await page.fill('#input', q)
    await page.press('#input', 'Meta+Enter')
  }
  await expect(page.locator('.question-queue summary')).toContainText('В очереди · 2')
  app.end()
  await expect(page.locator('.answer .content').last()).toContainText('Обновил')
  await saved(page)
  expect(readFileSync(app.dir + '/program.py', 'utf8')).toBe('print(2)\n')
  expectInitialProgram(app.calls.at(-1)!.request)
  expect(app.count()).toBe(1)
})

test('a fork can stream in the background while the original conversation continues', async ({
  page,
  app,
}) => {
  await enter(page, app.url)
  await ask(page, 'Как работает Modbus?')
  await saved(page)
  await expect(page.locator('.branch-bar')).toHaveCount(0)
  await options(page)
  const length = page.getByRole('slider', { name: 'Длина ответа' })
  await expect(length).toHaveValue('0')
  expect(app.calls[0].limit).toBe(2048)
  await length.press('End')
  await page.fill('#input', 'Продолжим про Modbus')
  await select(page, '.answer strong')
  await page.click('#forkHere')
  await page.fill('#value', 'Поток')
  await page.press('#value', 'Enter')
  await expect(page.locator('[data-at=pending]')).toHaveCount(2)
  app.chunk('**Отдельный** ответ')
  const streamed = page.locator('.answer strong').last()
  await expect(streamed).toHaveText('Отдельный')
  // The selection menu dismisses on scroll. Let the branch switch and
  // pending answer settle in the viewport before simulating the selection.
  await streamed.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect(streamed).toBeInViewport()
  await select(page, '.answer strong')
  // Playwright's automatic scroll on click can dismiss this floating menu.
  const button = await page.locator('#annotate').boundingBox()
  if (!button) throw Error('Missing annotation button')
  await page.mouse.click(button.x + button.width / 2, button.y + button.height / 2)
  await page.fill('#value', 'Примечание к ветке')
  await page.click('#apply')
  const root = page.locator('.branch-bar>button')
  const child = page.locator('.branch-bar>div button').first()
  await expect(child).toContainText('Отвечает')
  await root.click()
  await expect(page.locator('#input')).toHaveValue('Продолжим про Modbus')
  await expect(page.locator('article.user')).toHaveCount(1)
  await expect(page.locator('#send')).toContainText('В очередь')
  await page.press('#input', 'Enter')
  await expect(root).toContainText('В очереди')
  await page.click('#send')
  expect(app.calls[1].limit).toBe(4096)
  await options(page)
  await length.press('Home')
  await length.press('ArrowRight')
  await page.getByLabel('Лимит токенов').fill('440')
  await expect(page.locator('#input')).toHaveValue('Продолжим про Modbus')
  await page.press('#input', 'Enter')
  await expect(root).toContainText('В очереди')
  await options(page)
  await length.press('ArrowRight')
  await page.fill('#input', 'Основной черновик')
  await page.locator('.tree .title').last().click()
  await expect(page.locator('.answer strong').last()).toHaveText('Отдельный')
  await expect(page.locator('#input')).toHaveValue('')
  await page.fill('#input', 'Другой черновик')
  await root.click()
  await expect(page.locator('#input')).toHaveValue('Основной черновик')
  expect(app.calls).toHaveLength(2)
  app.chunk(' о RS-485')
  app.end()
  await saved(page)
  await expect(page.locator('article.user').last()).toContainText('Продолжим про Modbus')
  await expect(page.locator('#input')).toHaveValue('Основной черновик')
  await expect(page.locator('#count')).toHaveText('0')
  expect(app.calls).toHaveLength(3)
  expect(app.calls[2].limit).toBe(440)
  expect(app.calls[2].messages[0].content).toContain('1–3')
  expect(JSON.stringify(app.calls[2].messages)).toContain('Как работает Modbus?')
  expect(JSON.stringify(app.calls[2].messages)).not.toMatch(/Поток|Отдельный/)
  await child.click()
  await expect(page.locator('#count')).toHaveText('1')
  await expect(page.locator('#input')).toHaveValue('Другой черновик')
  await expect(page.locator('article.answer').last()).toContainText('Отдельный ответ о RS-485')
  await ask(page, 'А чем отличается RS-232?')
  await saved(page)
  expect(app.calls).toHaveLength(4)
  expect(JSON.stringify(app.calls[3].messages)).toContain('**Отдельный** ответ о RS-485')
  expect(JSON.stringify(app.calls[3].messages)).not.toContain('Продолжим про Modbus')
  await root.click()
  await expect(page.locator('article.user')).toHaveCount(2)
  await expect(page.locator('#input')).toHaveValue('Основной черновик')
  await ask(page, 'Следующий регистр')
  await saved(page)
  expect(JSON.stringify(app.calls[4].messages)).toContain('Продолжим про Modbus')
  expect(JSON.stringify(app.calls[4].messages)).not.toContain('RS-232?')

  await ask(page, 'Поток')
  await expect(page.locator('[data-at=pending]')).toHaveCount(2)
  app.chunk('Продолжение основной темы')
  await child.click()
  await expect(page.locator('#send')).toContainText('В очередь')
  await ask(page, 'Продолжение ветки')
  await expect(child).toContainText('В очереди')
  await expect(page.locator('article.answer').last()).toContainText('В очереди…')
  await page.fill('#input', 'Ещё одна мысль')
  await page.click('#send')
  await expect(page.locator('#input')).toHaveValue('Ещё одна мысль')
  await expect(page.locator('article.user').last()).toContainText('Продолжение ветки')
  await expect(page.locator('article.answer').last()).toContainText('Вопрос не отправлен')
  await ask(page, 'Продолжение ветки')
  await expect(child).toContainText('В очереди')
  await root.click()
  app.end()
  await expect.poll(() => app.calls.length).toBe(7)
  await expect(child).not.toContainText('Отвечает')
  await expect(page.locator('article.answer').last()).toContainText('Продолжение основной темы')
  await child.click()
  await expect(page.locator('article.user').last()).toContainText('Продолжение ветки')
  expect(JSON.stringify(app.calls[6].messages)).not.toContain('Продолжение основной темы')
})

test('old history with changing topics is a single stem until an explicit fork', async ({ page, app }) => {
  const id = randomUUID()
  const questions = ['Как устроен Modbus?', 'Зачем нужен RS-485?', 'Что такое сад Эпикура?']
  const legacy = JSON.stringify({
    id,
    turns: questions.map((question) => ({ question, answer: 'Ответ', model: 'llama' })),
  })
  const file = app.legacy(id, legacy)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await enter(page, app.url)
  await page.locator('.tree .title').click()
  await page.click('#openMap')
  await page.getByRole('button', { name: 'Дерево 3D' }).click()
  await expect(page.locator('.tree-leaf[transform]')).toHaveCount(3)
  await expect(page.locator('.tree-lines path')).toHaveCount(3)
  await expect(page.locator('.tree-lines [data-branch=root]')).toHaveCount(3)
  await expect(page.locator('.map-summary')).toContainText('Ответвлений 0')
  const points = await page.locator('.tree-view > svg').evaluate((svg) => {
    const paths = svg.querySelectorAll<SVGPathElement>('.tree-lines path')
    return Array.from(svg.querySelectorAll<SVGGElement>('.tree-leaf'), (node, i) => {
      const end = paths[i].getPointAtLength(paths[i].getTotalLength())
      const { e, f } = node.transform.baseVal.getItem(0).matrix
      return Math.hypot(end.x - e, end.y - f)
    })
  })
  expect(Math.max(...points)).toBeLessThan(0.02)
  expect(readFileSync(file, 'utf8')).toBe(legacy)
})

test('idea leaves preserve private notes, cite rendered text and fork from an inherited answer', async ({
  page,
  app,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await enter(page, app.url)
  await ask(page, 'Modbus')
  await saved(page)
  await page.locator('.answer strong').scrollIntoViewIfNeeded()
  await select(page, '.answer strong')
  // An already applied scroll may report after selectionchange.
  await page.locator('#feed').dispatchEvent('scroll')
  await page.click('#remember')
  await expect(page.locator('#count')).toHaveText('1')
  await ask(page, 'Регистры')
  await saved(page)
  await page.locator('.answer strong').last().scrollIntoViewIfNeeded()
  await select(page, '.answer strong')
  await page.click('#annotate')
  await page.fill('#value', 'Личная мысль')
  await page.click('#apply')
  await page.click('#hideNotes')
  const showTree = async () => {
    await page.click('#openMap')
    await page.getByRole('button', { name: 'Дерево 3D' }).click()
    await expect(page.locator('.tree-leaf[transform]').first()).toBeVisible()
  }
  await showTree()
  const manual = page.locator('.tree-idea[data-kind=note] .idea-target')
  const model = page.locator('.tree-idea[data-kind=model] .idea-target')
  await expect(manual).toHaveCount(2)
  await expect(model).toHaveCount(0)
  await manual.last().hover()
  await expect(page.locator('.idea-row[aria-pressed=true]')).toContainText('Личная мысль')
  await page.locator('.tree-leaf').first().locator('.leaf-target').click()
  await page.click('.idea-toggle')
  const start = page.locator('.idea-run button')
  await expect(start).toHaveText('Начать · 2')
  await start.click()
  await expect(model).toHaveCount(2)
  expect(app.ideas).toHaveLength(2)
  expect(JSON.stringify(app.ideas)).not.toContain('Личная мысль')
  await expect(start).toBeDisabled()
  await page.click('.idea-toggle')
  await model.first().click()
  await page.mouse.move(0, 0)
  await expect(page.locator('.idea-quote')).toHaveText('Интерфейс RS-485')
  await expect(page.locator('.idea-quote strong')).toHaveText('Интерфейс')
  await page.getByRole('button', { name: /К источнику/ }).click()
  await expect
    .poll(() => page.evaluate(() => CSS.highlights.get('focus')?.values().next().value?.toString()))
    .toBe('Интерфейс RS-485')
  await page.click('#openMap')
  await expect(page.locator('.tree-idea[data-kind=model]').first()).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.idea-quote')).toHaveText('Интерфейс RS-485')
  await expect(page.locator('.idea-quote strong')).toHaveText('Интерфейс')
  await model.last().click()
  await page.getByRole('button', { name: 'Углубиться' }).click()
  await expect(page.locator('#snippet')).toHaveText('Интерфейс RS-485')
  await expect(page.locator('#snippet strong')).toHaveText('Интерфейс')
  const chatId = new URL(page.url()).searchParams.get('chat')!
  await page.fill('#value', 'Подключение устройств')
  await page.press('#value', 'Enter')
  await saved(page)
  await expect(page.locator('#sessions .children .tree.active')).toHaveCount(1)
  expect(app.read(chatId).branches.at(-1).quote).toBe('**Интерфейс** RS-485')
  await showTree()
  await model.first().click()
  await page.getByRole('button', { name: 'Углубиться' }).click()
  await page.fill('#value', 'Дифференциальный сигнал')
  await page.press('#value', 'Enter')
  await saved(page)
  await expect(page.locator('#sessions .children .children .tree.active')).toHaveCount(1)
  await expect(page.locator('.branch-bar > div button')).toHaveCount(2)
  await expect(page.locator('article.user')).toHaveCount(2)
  expect(JSON.stringify(app.calls.at(-1).messages)).not.toMatch(/Регистры|Личная мысль|Подключение устройств/)
  await showTree()
  await expect(page.locator('.tree-lines [data-fork]')).toHaveCount(2)
  await expect(page.locator('.tree-leaf')).toHaveCount(4)
  await page.locator('.tree-leaf').last().locator('.leaf-target').click()
  await page.click('.idea-toggle')
  await expect(start).toHaveText('Начать · 1')
  await page.locator('.idea-run select').selectOption('all')
  await expect(start).toHaveText('Продолжить · 2')
  await expect(page.locator('.idea-settings [role=status]')).toContainText('Обработано 2 из 4. Тезисов 2.')
  expect(app.ideas).toHaveLength(2)
})

test('automatic ideas are opt-in per tab, apply to new answers and survive reopening the map', async ({
  page,
  app,
}) => {
  app.resident()
  await enter(page, app.url)
  await ask(page, 'Оптика')
  await saved(page)
  await page.click('#openMap')
  await page.click('.idea-toggle')
  const toggle = page.getByRole('checkbox', { name: /Автоматически/ })
  await expect(toggle).not.toBeChecked()
  expect(app.ideas).toHaveLength(0)
  await toggle.check()
  await page.keyboard.press('Escape')
  await ask(page, 'Какие бывают датчики?')
  await saved(page)
  await expect.poll(() => app.ideas.length).toBe(1)
  await page.click('#openMap')
  await expect(page.locator('.map-summary')).toContainText('Листьев 1')
  await page.click('.idea-toggle')
  await expect(toggle).toBeChecked()
  await toggle.uncheck()
  await page.keyboard.press('Escape')
  await ask(page, 'Ещё пример')
  await saved(page)
  await page.click('#openMap')
  await expect(page.locator('.map-summary')).toContainText('Листьев 1')
  expect(app.ideas).toHaveLength(1)
})

test('a paused batch shows completed leaves and resumes without reprocessing', async ({ page, app }) => {
  app.seed(3)
  app.pauseIdea(2)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await enter(page, app.url)
  await page.locator('.tree .title').click()
  await page.click('#openMap')
  await page.getByRole('button', { name: 'Дерево 3D' }).click()
  await page.click('.idea-toggle')
  const run = page.locator('.idea-run button')
  const leaves = page.locator('.tree-idea[data-kind=model]')
  await run.click()
  await expect.poll(() => app.ideas.length).toBe(2)
  await expect(leaves).toHaveCount(1)
  await expect(run).toHaveText('Стоп')
  const progress = page.getByRole('progressbar', { name: 'Извлечение тезисов' })
  await expect(progress).toHaveAttribute('aria-valuenow', '1')
  await expect(progress).toHaveAttribute('aria-valuemax', '3')
  await expect(progress).toHaveAttribute('aria-valuetext', 'Обработано 1 из 3')
  await expect(page.locator('.idea-controls .analysis-time')).not.toHaveText('0:00')
  const fraction = await progress.evaluate(
    (el) => el.firstElementChild!.getBoundingClientRect().width / el.getBoundingClientRect().width,
  )
  expect(fraction).toBeCloseTo(1 / 3, 2)
  await page.click('.idea-toggle')
  await expect(progress).toBeVisible()
  await expect(run).toHaveCount(0)
  await page.click('.idea-toggle')
  await run.click()
  await expect(progress).toHaveCount(0)
  await expect(run).toHaveText('Продолжить · 2')
  await expect(page.locator('.idea-settings [role=status]')).toContainText('Остановлено')
  await page.keyboard.press('Escape')
  await page.click('#openMap')
  await page.getByRole('button', { name: 'Дерево 3D' }).click()
  await page.click('.idea-toggle')
  await expect(run).toHaveText('Продолжить · 2')
  await run.click()
  await expect(leaves).toHaveCount(3)
  await expect(progress).toHaveCount(0)
  await expect(run).toBeDisabled()
  expect(app.ideas).toHaveLength(4)
})

test('idea progress follows the running branch and counts saved empty results when resuming', async ({
  page,
  app,
}) => {
  const id = seedPruning(app)
  const chat = app.read(id)
  chat.turns[0].ideas = []
  app.save(chat)
  app.pauseIdea(1)
  await enter(page, app.url)
  await page.locator('.tree .title').first().click()
  await page.click('#openMap')
  await page.click('.idea-toggle')
  const button = page.locator('.idea-run button')
  await expect(button).toHaveText('Продолжить · 1')
  const bounds = async (selector: string) => (await page.locator(selector).boundingBox())!
  const toggle = await bounds('.idea-toggle')
  const row = await bounds('.idea-run')
  const text = await bounds('.idea-settings p')
  expect(row.y - toggle.y - toggle.height).toBeGreaterThanOrEqual(12)
  expect(text.y - row.y - row.height).toBeGreaterThanOrEqual(10)
  await button.click()
  const meter = page.getByRole('progressbar', { name: 'Извлечение тезисов' })
  await expect(meter).toHaveAttribute('aria-valuetext', 'Обработано 1 из 2')
  await expect(page.locator('.idea-run select')).toBeDisabled()
  await page.locator('.map-step').filter({ hasText: 'Тест?' }).click()
  await expect(meter).toHaveAttribute('aria-valuetext', 'Обработано 1 из 2')
  await expect(page.locator('.idea-run option:checked')).toHaveText('Ветка · Основная линия')
  await button.click()
  await expect(meter).toHaveCount(0)
  await expect(page.locator('.idea-run option:checked')).toHaveText('Ветка · Тест')
  expect(app.ideas).toHaveLength(1)
})

test('first answer shows activity on a small screen and closing the map cancels extraction', async ({
  page,
  app,
}) => {
  app.seed(1)
  app.pauseIdea(1)
  await enter(page, app.url)
  await page.click('.tree .title')
  await page.setViewportSize({ width: 360, height: 700 })
  await page.click('#openMap')
  await page.click('.idea-toggle')
  await page.locator('.idea-run select').selectOption('one')
  await page.click('.idea-run button')
  const meter = page.getByRole('progressbar', { name: 'Извлечение тезисов' })
  await expect(meter).toHaveAttribute('aria-valuenow', '0')
  await expect(meter).toHaveAttribute('aria-valuemax', '1')
  await expect(meter).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.idea-run button')).toBeInViewport({ ratio: 1 })
  await expect.poll(() => app.ideas.length).toBe(1)
  await page.keyboard.press('Escape')
  await expect(meter).toHaveCount(0)
  await page.click('#openMap')
  await page.click('.idea-toggle')
  await expect(page.locator('.idea-run button')).toHaveText('Начать · 1')
})

test('the 3D layout switch preserves the selected note, camera, and original fork count', async ({
  page,
  app,
}) => {
  app.seed(8)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await enter(page, app.url)
  await page.locator('.tree .title').click()
  const openTree = async () => {
    await page.click('#openMap')
    await page.getByRole('button', { name: 'Дерево 3D' }).click()
    await expect(page.locator('.tree-leaf[transform]')).toHaveCount(8)
  }
  await openTree()
  const lines = page.getByRole('button', { name: 'Линии', exact: true })
  const crown = page.getByRole('button', { name: 'Крона', exact: true })
  const questions = page.locator('.tree-leaf')
  const note = page.locator('.tree-idea[data-kind=note]')
  const twigs = page.locator('.tree-twigs path')
  await expect(lines).toHaveAttribute('aria-pressed', 'true')
  await note.locator('.idea-target').click()
  await page.getByRole('button', { name: 'Увеличить' }).click()
  const surface = page.locator('.tree-view > svg')
  const box = (await surface.boundingBox())!
  await page.mouse.move(box.x + 90, box.y + 120)
  await page.mouse.down()
  await page.mouse.move(box.x + 160, box.y + 124, { steps: 5 })
  await page.mouse.up()
  const before = await questions.first().getAttribute('transform')
  const plane = await page.locator('.tree-ground path').first().getAttribute('d')
  await crown.click()
  await expect(crown).toHaveAttribute('aria-pressed', 'true')
  await expect(twigs).toHaveCount(7)
  await expect(twigs.first()).toHaveAttribute('d', /^M.+C/)
  await expect(page.locator('.tree-idea')).toHaveCount(0)
  await expect(page.locator('.tree-lines [data-fork]')).toHaveCount(0)
  await expect(page.locator('.map-reader .idea-row[aria-pressed=true]')).toContainText('К началу')
  await expect(questions.first()).toHaveAttribute('aria-pressed', 'true')
  await expect(questions.first()).not.toHaveAttribute('transform', before!)
  await expect(page.locator('.tree-actions')).toContainText('130%')
  await lines.click()
  await expect(twigs).toHaveCount(0)
  await expect(note).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.tree-actions')).toContainText('130%')
  await expect(page.locator('.tree-ground path').first()).toHaveAttribute('d', plane!)
  await crown.click()
  await page.getByRole('button', { name: 'Сбросить вид', exact: true }).click()
  await questions.nth(3).locator('.leaf-target').click()
  await expect(page.locator('.map-reader h3')).toContainText('датчика 3?')
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 390, height: 844 })
  await openTree()
  await expect(crown).toHaveAttribute('aria-pressed', 'true')
  await lines.click()
  await expect(note).toHaveCount(1)
  await crown.click()
  await expect(twigs).toHaveCount(7)
  await expect(page.locator('.tree-status')).toBeInViewport({ ratio: 1 })
  expect(app.calls).toHaveLength(0)
})

test('export full conversation, validate before import and continue an independent copy', async ({
  page,
  app,
}) => {
  const original = app.seed(36, 'Проверка экспорта')
  await enter(page, app.url)
  await page.locator('.tree .title').first().click()
  await expect(page.locator('#openMap')).toBeVisible()
  await page.locator('.tree.active .menu').click()
  await page.click('#transfer')
  const waiting = page.waitForEvent('download')
  await page.getByText('Скачать дерево JSON').click()
  const file = await waiting
  const buffer = readFileSync(await file.path())
  const doc = JSON.parse(buffer.toString())
  expect(buffer.length).toBeGreaterThan(32000)
  expect(doc.turns).toHaveLength(36)
  expect(doc.turns[0].answer.length).toBeGreaterThan(320)
  expect(buffer.toString()).not.toContain(original)
  expect(buffer.toString()).not.toContain('К началу')
  const input = page.getByLabel('Файл дерева')
  const info = { name: 'kepos.tree.json', mimeType: 'application/json' }
  await input.setInputFiles({ ...info, buffer: Buffer.from('{}') })
  await expect(page.locator('#treeTransfer [role=alert]')).toBeVisible()
  await input.setInputFiles({ ...info, buffer })
  await page.getByText('Импортировать как новую беседу').click()
  await expect(page.locator('#sessions .tree')).toHaveCount(2)
  await expect(page.locator('.answer .meta small').last()).toHaveText('ОТВЕТ ИЗ ФАЙЛА')
  expect(app.calls).toHaveLength(0)
  await ask(page, 'Продолжить копию')
  await saved(page)
  expect(app.calls[0].messages.length).toBeLessThan(26)
  expect(app.calls[0].messages.at(-1)?.content).toBe('Продолжить копию')
  expect(JSON.stringify(app.calls[0].messages)).toContain('Как проверить показание датчика 35?')
  expect(app.read(original).turns).toHaveLength(36)
})

test('five levels keep their real boundaries, sticky titles and source links across pages', async ({
  page,
  app,
}) => {
  const id = randomUUID()
  const turns = Array.from({ length: 36 }, (_, i) => ({
    id: 'q' + i,
    branch: i ? 'b' + Math.min(i, 5) : 'root',
    question: 'Вопрос ' + i,
    answer: 'Ответ ' + i,
    model: 'llama',
  }))
  const branches = Array.from({ length: 5 }, (_, i) => ({
    id: 'b' + (i + 1),
    title: 'Тема ' + (i + 1),
    parent: i ? 'b' + i : 'root',
    at: 'q' + i,
    quote: 'Ответ ' + i,
    start: 0,
    side: 'answer',
  }))
  app.save({ id, createdAt: Date.now(), title: 'Пять уровней', turns, branches, notes: [] })
  await enter(page, app.url)
  await page.locator('#sessions .tree .title').last().click()
  const current = page.locator('.branch-divider:has(.branch-current)')
  await expect(current).toContainText('Уровень 05')
  await expect(current).toBeInViewport()
  await expect(page.locator('.branch-source')).toHaveCount(0)
  await expect(page.locator('#map [data-fork]')).toHaveCount(5)
  await current.locator('button').click()
  await expect(page.locator('article.user[data-index="5"]')).toBeInViewport()
  await expect(page.locator('#map button').nth(5)).toHaveClass('active')
  await page.locator('.branch-source button').last().click()
  await expect
    .poll(() => page.evaluate(() => CSS.highlights.get('focus')?.values().next().value?.toString()))
    .toBe('Ответ 4')
  await page.locator('#earlier').click()
  await expect(page.locator('.branch-divider strong')).toHaveText([
    'Основная беседа',
    'Тема 1',
    'Тема 2',
    'Тема 3',
    'Тема 4',
    'Тема 5',
  ])
  await expect(page.locator('.branch-source')).toHaveCount(5)
  await page.click('#settings')
  await page.click('#swatches [data-theme="green"]')
  await page.keyboard.press('Escape')
  const tones = await page
    .locator('.origin')
    .evaluateAll((rows) => rows.map((row) => getComputedStyle(row).borderTopColor))
  expect(new Set(tones).size).toBe(5)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.branch-bar [aria-pressed=true]')).toBeInViewport({ ratio: 0.9 })
  await page.locator('#map [data-fork]').last().click()
  await expect(current).toBeInViewport()
  expect(await current.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.locator('.branch-bar>button').click()
  await expect(page.locator('.branch-divider')).toHaveCount(0)
  await expect(page.locator('#map [data-fork]')).toHaveCount(0)
})

test('bookmarks restore a branch, a paged answer and browser history without copying credentials', async ({
  page,
  app,
}) => {
  const id = app.seed(45, 'Сохранённый чат')
  const chat = app.read(id)
  const branch = randomUUID()
  chat.branches.push({
    id: branch,
    parent: 'root',
    at: 't40',
    title: 'Дочерняя тема',
    quote: 'Разберём',
    side: 'answer',
    start: 0,
  })
  chat.turns.push({
    id: 'child',
    branch,
    question: 'Подробности',
    answer: 'Ответ в ветке',
    model: 'ollama:local',
  })
  app.save(chat)
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (value: string) => {
          document.body.dataset.copied = value
        },
      },
    }),
  )
  await enter(page, app.url)
  await page.locator('#sessions .tree .title').first().click()
  await expect(page).toHaveURL(new RegExp('chat=' + id + '&branch=root$'))
  await page.fill('#input', 'Черновик основы')
  await page.locator('#sessions .tree .title').last().click()
  await expect(page).toHaveURL(new RegExp('branch=' + branch + '$'))
  await page.locator('header .copy-link').click()
  await expect(page.locator('body')).toHaveAttribute('data-copied', page.url())
  await page.locator('#map button').nth(2).click()
  await page.locator('article.answer[data-index="2"] .copy-link').click()
  const saved = page.url()
  expect(saved).toBe(new URL(app.url).origin + '/?chat=' + id + '&branch=' + branch + '&turn=t2&side=answer')
  await expect(page.locator('body')).toHaveAttribute('data-copied', saved)
  await page.goBack()
  await expect(page.locator('#input')).toHaveValue('Черновик основы')
  await page.goForward()
  const answer = page.locator('article.answer[data-index="2"]')
  await expect(answer).toBeInViewport()
  await page.reload()
  await expect(answer).toBeInViewport()
  await expect(page.locator('#model')).toHaveValue('ollama:local')
  await page.click('#fresh')
  await expect(page).toHaveURL(new URL(app.url).origin + '/')
  await page.click('#openBookmark')
  const input = page.getByLabel('Ссылка Kepos')
  await input.fill(app.url)
  await expect(page.locator('#openLink .primary')).toBeDisabled()
  await input.fill(saved.replace(new URL(app.url).origin, 'http://127.0.0.1:12345'))
  await input.press('Enter')
  await expect(answer).toBeInViewport()
  await expect(page).toHaveURL(saved)
  await page.goto(saved.replace('turn=t2', 'turn=missing'))
  await expect(page.locator('#notice')).toContainText('Этого сообщения нет')
  expect(new URL(page.url()).searchParams.has('turn')).toBe(false)
  expect(app.calls).toHaveLength(0)
})

test('a clean bookmark carries no authority and a launch on a new session opens the exact target', async ({
  page,
  app,
}) => {
  const id = app.seed(60, 'Закрытая беседа')
  const session = new URL(app.url)
  const bookmark = session.origin + '/?chat=' + id + '&branch=root&turn=t1&side=question'
  await page.goto(bookmark)
  await expect(page.locator('#pairing')).toBeVisible()
  await expect(page.locator('#sessions')).toHaveCount(0)
  await expect(page).toHaveURL(bookmark)
  await page.evaluate(() => sessionStorage.setItem('token', 'expired'))
  await page.reload()
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('token'))).toBe(null)
  await expect(page).toHaveURL(bookmark)
  await page.goto(session.origin + '/')
  await page.goto(bookmark + session.hash)
  await expect(page).toHaveURL(bookmark)
  await expect(page.locator('article.user[data-index="1"]')).toBeInViewport()
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await page.locator('article.user[data-index="1"] .copy-link').click()
  await expect(page.getByLabel('Ссылка', { exact: true })).toHaveValue(bookmark)
  expect(app.calls).toHaveLength(0)
})

test('garden shows all sessions, filters by fork, and opens the selected branch without inference', async ({
  page,
  app,
}) => {
  const id = app.seed(3, 'Дерево протоколов')
  const data = app.read(id)
  const branch = randomUUID()
  data.branches.push({
    id: branch,
    parent: 'root',
    at: 't1',
    title: 'Витая пара',
    side: 'answer',
    start: 0,
    quote: 'Разберём',
  })
  data.turns.push({
    id: 'q',
    branch,
    question: 'Зачем скручивают провода?',
    answer: 'Для защиты от помех',
    model: 'llama',
  })
  app.save(data)
  for (let i = 0; i < 61; i++) app.seed(1, 'Чат ' + i)
  const reads: string[] = []
  page.on('request', (req) => {
    if (['/graph', '/read', '/send', '/turn'].includes(new URL(req.url()).pathname)) reads.push(req.url())
  })
  await enter(page, app.url)
  await page.getByRole('button', { name: 'Сад', exact: true }).click()
  const trees = page.locator('.garden-tree')
  await expect(trees).toHaveCount(62)
  await page.getByRole('button', { name: 'Весь сад' }).click()
  await expect(page.locator('.garden-tree svg')).toHaveCount(62)
  await page.setViewportSize({ width: 375, height: 810 })
  await expect(page.locator('#garden')).toBeVisible()
  await expect
    .poll(() =>
      page
        .locator('.garden-view')
        .evaluate((n) => n.scrollHeight <= n.clientHeight + 1 && n.scrollWidth <= n.clientWidth + 1),
    )
    .toBe(true)
  const search = page.getByLabel('Поиск в саду')
  await search.fill('ничего')
  await expect(page.locator('#garden')).toContainText('Нет совпадений')
  await search.fill('витая')
  await expect(trees).toHaveCount(1)
  await expect(page.locator('.garden-details')).toContainText('Вопросов 4')
  const choice = page.getByLabel('Ветка беседы', { exact: true })
  await expect(choice).toHaveValue(branch)
  await choice.selectOption('root')
  await expect(choice).toHaveValue('root')
  await choice.selectOption(branch)
  expect(reads).toEqual([])
  await trees.first().click()
  const preview = page.getByRole('region', { name: 'Предпросмотр беседы' })
  await expect(preview.locator('blockquote')).toHaveText('Разберём')
  await expect(preview.locator('article')).toHaveCount(1)
  await expect(preview).toContainText('Для защиты от помех')
  await choice.selectOption('root')
  await expect(preview.locator('article')).toHaveCount(3)
  await expect(preview).not.toContainText('Для защиты от помех')
  await choice.selectOption(branch)
  await expect(preview).toContainText('Зачем скручивают провода?')
  expect(reads.map((r) => new URL(r).pathname)).toEqual(['/read', '/read', '/read'])
  await page.locator('.garden-details .primary').click()
  await expect(page.locator('.answer .content').last()).toHaveText('Для защиты от помех')
  await page.click('#showHistory')
  await page.click('#openGarden')
  await expect(choice).toHaveValue(branch)
  await page.keyboard.press('Escape')
  await expect(page.locator('#garden')).toHaveCount(0)
  expect(app.calls).toHaveLength(0)
})

test('focus preserves reading position and drafts, shortcuts toggle the tree and the garden', async ({
  page,
  app,
}) => {
  app.seed(12)
  await enter(page, app.url)
  await page.click('.tree .title')
  await page.click('#notes')
  const input = page.locator('#input')
  await input.fill('Черновик')
  const modifier = (await page.evaluate(() => navigator.platform.includes('Mac'))) ? 'Control' : 'Alt'
  const key = (letter: string) => page.keyboard.press(modifier + '+Shift+Key' + letter)
  const focus = page.locator('#focusMode')
  const answer = page.locator('article.answer[data-index="5"]')
  await answer.evaluate((e) => e.scrollIntoView({ block: 'start' }))
  await key('F')
  await expect(focus).toHaveAttribute('aria-pressed', 'true')
  await expect(answer).toBeInViewport()
  await expect(input).toBeFocused()
  for (const selector of ['#history', '#model', '#map', '#notebook', '.meta', '#openMap'])
    await expect(page.locator(selector).first()).toBeHidden()
  await key('T')
  await expect(page.locator('.tree-view > svg')).toBeFocused()
  await expect(page.locator('.tree-leaf')).toHaveCount(12)
  await key('T')
  await expect(page.locator('#conversationMap')).toHaveCount(0)
  await expect(answer).toBeInViewport()
  await key('G')
  await expect(page.locator('.garden-tree')).toHaveCount(1)
  await key('F')
  await key('G')
  await expect(page.locator('#garden')).toHaveCount(0)
  await expect(focus).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(focus).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('#history')).toBeVisible()
  await expect(page.locator('#notebook')).toBeVisible()
  await expect(input).toHaveValue('Черновик')
  await page.click('#openMap')
  await expect(page.locator('.tree-view > svg')).toBeFocused()
  await page.getByRole('button', { name: 'Схема', exact: true }).click()
  await expect(page.locator('.map-viewport')).toBeVisible()
  await key('T')
  await expect(page.locator('.tree-view')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.click('.menu')
  await key('T')
  await expect(page.locator('#conversationMap')).toHaveCount(0)
  await expect(page.locator('#action')).toBeVisible()
  expect(app.calls).toHaveLength(0)
})

test('OLED brightness changes live, follows the reader and persists separately per dark theme', async ({
  page,
  app,
}) => {
  app.seed(1)
  await enter(page, app.url)
  await page.click('.tree .title')
  await page.click('#settings')
  const slider = page.getByRole('slider', { name: 'Яркость текста' })
  const color = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => {
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d')!
        ctx.fillStyle = getComputedStyle(el).color
        ctx.fillRect(0, 0, 1, 1)
        return Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3))
      })
  await expect(slider).toHaveValue('78')
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(0, 0, 0)')
  const text = '.answer .content'
  expect(await color(text)).toEqual([190, 190, 190])
  await slider.press('End')
  expect(await color(text)).toEqual([244, 244, 244])
  await slider.press('Home')
  const dim = await color(text)
  expect(dim).toEqual([146, 146, 146])
  await page.keyboard.press('Escape')
  await page.click('#focusMode')
  expect(await color(text)).toEqual(dim)
  await page.locator('.reading-tools').getByText('Дерево').click()
  expect(await color('.tree-view')).toEqual(dim)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.click('#settings')
  await page.click('#swatches [data-theme="green"]')
  await expect(slider).toHaveValue('100')
  await slider.press('ArrowLeft')
  await page.click('#swatches [data-theme="light"]')
  await expect(slider).toHaveCount(0)
  await page.click('#swatches [data-theme="graphite"]')
  await expect(slider).toHaveValue('100')
  await page.click('#swatches [data-theme="oled"]')
  await expect(slider).toHaveValue('60')
  await expect.poll(() => page.evaluate(() => localStorage.getItem('kepos.textBrightness.oled'))).toBe('60')
  await page.reload()
  await page.click('#settings')
  await page.click('#swatches [data-theme="oled"]')
  await expect(slider).toHaveValue('60')
  await page.getByRole('button', { name: 'Сбросить яркость текста' }).click()
  await expect(slider).toHaveValue('78')
  await page.click('#swatches [data-theme="green"]')
  await expect(slider).toHaveValue('99')
  await page.setViewportSize({ width: 375, height: 510 })
  await slider.scrollIntoViewIfNeeded()
  await expect(slider).toBeInViewport()
  await page.keyboard.press('Escape')
  await page.click('#showHistory')
  await expect(page.locator('#sessions .tree')).toBeVisible()
  expect(app.calls).toHaveLength(0)
})

test('copy the completed answer as exact Markdown, including in focus mode', async ({ page, app }) => {
  await enter(page, app.url)
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          document.body.dataset.copied = text
        },
      },
    }),
  )
  await ask(page, 'Поток')
  await expect(page.locator('.answer [data-at=pending]')).toHaveCount(1)
  const copy = page.getByRole('button', { name: 'Скопировать весь ответ' })
  const start = '**Итог** $-12В$\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n'
  const end = '```ts\nconst x = 42\n```\n\nПоследняя строка.'
  app.chunk(start)
  await expect(page.locator('.answer strong')).toHaveText('Итог')
  await expect(copy).toHaveCount(0)
  app.chunk(end)
  app.end()
  await saved(page)
  await expect(copy).toHaveCount(1)
  const url = page.url()
  await copy.click()
  await expect(copy).toHaveText('Скопировано')
  await expect(page.locator('body')).toHaveAttribute('data-copied', start + end)
  expect(page.url()).toBe(url)
  await ask(page, 'Второй вопрос')
  await saved(page)
  await page.click('#focusMode')
  await expect(copy).toHaveCount(2)
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await copy.first().click()
  const field = page.getByLabel('Весь ответ в Markdown')
  await expect(field).toHaveValue(start + end)
  expect(
    await field.evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd)),
  ).toBe(start + end)
  await page.keyboard.press('Escape')
  await expect(field).toHaveCount(0)
  await expect(page.locator('#focusMode')).toHaveAttribute('aria-pressed', 'true')
})

test('3D garden rotates, filters by local day and opens a matching branch on mobile', async ({
  page,
  app,
}) => {
  // Comparing exact projected paths after camera reset requires still air.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const id = app.seed(5, 'Первое дерево')
  const data = app.read(id)
  data.createdAt = +new Date(2022, 0, 5, 12)
  const branch = randomUUID()
  data.branches.push({
    id: branch,
    parent: 'root',
    at: 't1',
    title: 'Цветение',
    side: 'answer',
    start: 0,
    quote: 'Разберём',
  })
  data.turns.push({ ...data.turns[0], branch, id: 'tip', answer: 'Новая ветка' })
  app.save(data)
  const second = app.seed(8, 'Второе дерево')
  app.save({ ...app.read(second), estimatedDate: true })
  await enter(page, app.url)
  await page.click('#openGarden')
  await page.getByRole('button', { name: '3D · по дням' }).click()
  const days = page.getByLabel('День беседы')
  await expect(days.locator('option')).toHaveCount(3)
  const trees = page.locator('.space-tree')
  await expect(trees).toHaveCount(2)
  await trees.first().click()
  await expect(page.locator('.garden-preview article')).toHaveCount(8)
  await expect(page.locator('.garden-details')).toContainText('≈')
  const stem = trees.first().locator('.stem')
  const initial = await stem.getAttribute('d')
  const box = (await page.locator('.garden-space').boundingBox())!
  await page.mouse.move(box.x + 40, box.y + 40)
  await page.mouse.down()
  await page.mouse.move(box.x + 120, box.y + 55, { steps: 5 })
  await page.mouse.up()
  await expect(stem).not.toHaveAttribute('d', initial!)
  await page.getByLabel('Сбросить вид сада').click()
  await expect(stem).toHaveAttribute('d', initial!)
  await page.getByLabel('Приблизить сад').click()
  await expect(stem).not.toHaveAttribute('d', initial!)
  await days.selectOption({ index: 2 })
  await expect(page.locator('.garden-preview')).toHaveCount(0)
  await expect(trees).toHaveCount(1)
  await expect(page.locator('.garden-details')).toContainText('2022')
  await days.selectOption('')
  await trees.last().click()
  await expect(page.locator('.garden-details')).toContainText('Первое дерево')
  await page.setViewportSize({ width: 375, height: 810 })
  await page.getByLabel('Поиск в саду').fill('цветение')
  await expect(trees).toHaveCount(1)
  await expect(page.getByLabel('Ветка беседы', { exact: true })).toHaveValue(branch)
  expect(await page.locator('#garden').evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true)
  await page.locator('.garden-details .primary').click()
  await expect(page.locator('.answer .content').last()).toHaveText('Новая ветка')
  expect(app.calls).toHaveLength(0)
})

test('reflection is opt-in and preserves the original stem and selected question after reopening', async ({
  page,
  app,
}) => {
  const id = app.seed(9, 'История вопросов')
  const before = app.read(id)
  const calls: string[] = []
  page.on('request', (req) => {
    if (req.url().endsWith('/reflect')) calls.push(req.url())
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await enter(page, app.url)
  await page.locator('.tree .title').click()
  await page.click('#openMap')
  await page.getByRole('button', { name: 'Рефлексия', exact: true }).click()
  expect(calls).toHaveLength(0)
  const resume = app.pauseReflection()
  await page.getByRole('button', { name: 'Разобрать по темам' }).click()
  const progress = page.getByRole('progressbar', { name: 'Рефлексия' })
  try {
    await expect(progress).toHaveAttribute('aria-valuenow', '3')
    await expect(progress).toHaveAttribute('aria-valuemax', '9')
    await expect(page.locator('.reflect-setup')).toContainText('Распределено 3 из 9')
    await expect(page.getByLabel('Перейти к теме')).toHaveCount(0)
  } finally {
    resume()
  }
  await expect(progress).toHaveCount(0)
  const choose = page.getByLabel('Перейти к теме')
  await expect(choose.locator('option')).toHaveCount(3)
  await expect(page.getByRole('button', { name: 'Всё разобрано' })).toBeDisabled()
  await expect(
    page.locator(
      '#history .library-filter optgroup:is([label="Категории"],[label="Типы задач"],[label="Теги"]) option',
    ),
  ).toHaveText([
    'Философия · 1',
    'Электроника · 1',
    'Обсуждение · 1',
    'Практика · 1',
    'Линейная алгебра · 1',
    'Эпикур · 1',
    'Modbus · 1',
    'RS-485 · 1',
  ])
  await choose.selectOption({ index: 1 })
  await expect(page.locator('.map-reader h3')).toHaveText(before.turns[1].question)
  await page.getByRole('button', { name: 'Дерево 3D' }).click()
  await expect(page.locator('.tree-lines [data-topic="Сад Эпикура"]')).toHaveCount(3)
  await expect(page.locator('.tree-leaf')).toHaveCount(9)
  await page.getByRole('button', { name: 'Оригинал', exact: true }).click()
  await expect(page.locator('.tree-lines [data-topic]')).toHaveCount(0)
  await expect(page.locator('.tree-lines [data-fork]')).toHaveCount(0)
  await expect(page.locator('.tree-leaf[aria-pressed=true]')).toHaveAttribute(
    'aria-label',
    before.turns[1].question,
  )
  await page.keyboard.press('Escape')
  await page.click('#openMap')
  await page.getByRole('button', { name: 'После рефлексии' }).click()
  await expect(choose.locator('option')).toHaveCount(3)
  await page.setViewportSize({ width: 375, height: 810 })
  expect(await page.locator('#conversationMap').evaluate((n) => n.scrollWidth <= n.clientWidth + 1)).toBe(
    true,
  )
  await choose.selectOption({ index: 2 })
  const question = await page.locator('.map-reader h3').innerText()
  await page.getByText('Открыть в чате').click()
  await expect(page.locator('#conversationMap')).toHaveCount(0)
  await page.click('#openMap')
  await expect(choose).toHaveValue('2')
  await expect(page.locator('.map-reader h3')).toHaveText(question)
  await expect(page.locator('.tree-leaf')).toHaveCount(9)
  await page.keyboard.press('Escape')
  expect(calls).toHaveLength(1)
  const after = app.read(id)
  expect(after.turns).toEqual(before.turns)
  expect(after.branches).toEqual([])
  await page.click('#showHistory')
  await page.click('#openGarden')
  await page.getByRole('button', { name: 'После рефлексии' }).click()
  await expect(page.locator('.garden-details')).toContainText('Тем 3')
  await page.getByRole('button', { name: '3D · по дням' }).click()
  const stem = page.locator('.space-tree .stem')
  await expect(stem).toHaveAttribute('d', /^M/)
  const reflected = await stem.getAttribute('d')
  await page.getByRole('button', { name: 'Оригинал', exact: true }).click()
  await expect(stem).not.toHaveAttribute('d', reflected!)
  expect(calls).toHaveLength(1)
})

test('saved ideas and empty results stay complete when switching scope, reopening and adding a reply', async ({
  page,
  app,
}) => {
  const id = app.seed(2)
  const chat = app.read(id)
  chat.turns[0].ideas = []
  chat.turns[1].ideas = [{ text: 'Сохранено', quote: 'Разберём', start: 0 }]
  app.save(chat)
  await enter(page, app.url)
  await page.locator('.tree .title').click()
  await page.click('#openMap')
  const toggle = page.locator('.idea-toggle')
  const run = page.locator('.idea-run button')
  const status = page.locator('.idea-settings [role=status]')
  await expect(toggle).toContainText('Тезисы · готово')
  await toggle.click()
  await expect(run).toBeDisabled()
  await expect(status).toContainText('Обработано 2 из 2. Тезисов 1.')
  await page.locator('.idea-run select').selectOption('one')
  await page.locator('.map-step').first().click()
  await expect(status).toContainText('Обработано 1 из 1. Тезисов 0.')
  await expect(run).toBeDisabled()
  await page.keyboard.press('Escape')
  await ask(page, 'Новый вопрос')
  await saved(page)
  await page.click('#openMap')
  await expect(toggle).toContainText('Тезисы · 2 из 3')
  await toggle.click()
  await expect(run).toHaveText('Продолжить · 1')
  expect(app.ideas).toHaveLength(0)
  await run.click()
  await expect(run).toBeDisabled()
  await expect(status).toContainText('Обработано 3 из 3. Тезисов 2.')
  await page.keyboard.press('Escape')
  await page.click('#openMap')
  await toggle.click()
  await page.locator('.idea-run select').selectOption('all')
  await expect(run).toHaveText('Готово ✓')
  await expect(run).toBeDisabled()
  expect(app.ideas).toHaveLength(1)
})

test('model ideas use shorter stems than notes at the same anchor without shifting the tree', async ({
  page,
  app,
}) => {
  const id = app.seed(3)
  const data = app.read(id)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await enter(page, app.url)
  await page.locator('.tree .title').click()
  // Compare projected lengths in equal viewports despite different reader heights.
  await page.addStyleTag({
    content: '.tree-view > svg { height: 480px !important; width: 720px !important }',
  })
  async function measure() {
    await page.click('#openMap')
    await page.getByRole('button', { name: 'Дерево 3D' }).click()
    const path = page.locator('.idea-stalk[d]')
    await expect(path).toHaveCount(1)
    return path.evaluate((p: SVGPathElement) => {
      const start = p.getPointAtLength(0)
      return {
        x: start.x,
        y: start.y,
        length: p.getTotalLength(),
        stem: document.querySelector('.tree-lines path')!.getAttribute('d'),
      }
    })
  }
  const note = await measure()
  await page.locator('.idea-target').click()
  await expect(page.locator('.idea-row[aria-pressed=true]')).toContainText('К началу')
  await page.keyboard.press('Escape')
  data.notes = []
  data.turns[0].ideas = [{ quote: 'Разберём', start: 0, text: 'Первый тезис' }]
  app.save(data)
  const model = await measure()
  await expect(page.locator('.map-reader h3')).toContainText('датчика 0?')
  await expect(page.locator('.idea-row[aria-pressed=true]')).toHaveCount(0)
  expect(model.stem).toBe(note.stem)
  expect(model.x).toBeCloseTo(note.x, 1)
  expect(model.y).toBeCloseTo(note.y, 1)
  expect(model.length / note.length).toBeCloseTo(0.42, 2)
  await page.locator('.idea-target').click()
  await expect(page.locator('.idea-quote')).toHaveText('Разберём')
})

test('share the owner tree with an independent offline client and return a compatible copy', async ({
  page,
  app,
  browser,
}) => {
  const id = app.seed(5)
  const chat = app.read(id)
  chat.turns[0].ideas = [{ text: 'Модельный тезис', quote: 'Разберём', start: 0 }]
  chat.turns[1].ideas = []
  chat.topics = [
    { title: 'Первая', turns: ['t0', 't2'] },
    { title: 'Вторая', turns: ['t1', 't3', 't4'] },
  ]
  app.save(chat)
  await enter(page, app.url)
  await page.click('.tree .title')
  await page.click('#openMap')
  await page.getByRole('button', { name: 'После рефлексии' }).click()
  await page.getByRole('button', { name: 'Дерево 3D' }).click()
  await page.getByRole('button', { name: 'Крона', exact: true }).click()
  await page.keyboard.press('Escape')
  await page.locator('.tree.active .menu').click()
  await page.click('#transfer')
  async function download(client: Page) {
    const toggle = client.getByLabel('Включить тезисы, темы и вид дерева')
    await expect(toggle).not.toBeChecked()
    await toggle.check()
    const download = client.waitForEvent('download')
    await client.getByText('Скачать дерево JSON').click()
    return readFileSync(await (await download).path())
  }
  const buffer = await download(page)
  const doc = JSON.parse(buffer.toString())
  expect(doc.view).toEqual({ layout: 'crown', structure: 'topics' })
  expect(buffer.toString()).not.toContain('К началу')
  const viewer = await site()
  const other = await browser.newPage()
  try {
    await other.goto(viewer.url)
    await other.getByText('Открыть дерево без модели').click()
    await other
      .getByLabel('Файл дерева')
      .setInputFiles({ name: 'tree.json', mimeType: 'application/json', buffer })
    await expect(other.locator('.transfer-preview svg [data-index]')).toHaveCount(5)
    await other.getByText('Импортировать как новую беседу').click()
    await other.click('#openMap')
    await expect(other.getByRole('button', { name: 'Крона', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(other.locator('.tree-lines [data-topic="Первая"]')).toHaveCount(2)
    await other.getByRole('button', { name: 'Линии', exact: true }).click()
    await expect(other.locator('.tree-idea[data-kind=model]')).toHaveCount(1)
    await expect(other.locator('.tree-idea[data-kind=note]')).toHaveCount(0)
    await other.keyboard.press('Escape')
    await other.locator('.tree.active .menu').click()
    await other.click('#transfer')
    const copy = await download(other)
    expect(JSON.parse(copy.toString())).toEqual({ ...doc, view: { ...doc.view, layout: 'lines' } })
    await page
      .getByLabel('Файл дерева')
      .setInputFiles({ name: 'copy.json', mimeType: 'application/json', buffer: copy })
    await page.getByText('Импортировать как новую беседу').click()
    await expect(page.locator('#sessions .tree')).toHaveCount(2)
    await page.click('#openMap')
    await expect(page.locator('.tree-idea[data-kind=model]')).toHaveCount(1)
    expect(app.calls).toHaveLength(0)
    expect(viewer.calls).toHaveLength(0)
  } finally {
    await other.close()
    viewer.close()
  }
})

test('power profile keeps its CPU setting with an explicit independent answer limit', async ({
  page,
  app,
}) => {
  await enter(page, app.url)
  await options(page)
  const power = page.getByLabel('Режим энергопотребления')
  const limit = page.getByLabel('Лимит токенов')
  await power.selectOption('eco')
  await expect(limit).toHaveValue('64')
  await page.locator('.generation-budget summary').click()
  const cap = page.getByLabel('Ограничивать длину по профилю питания')
  await expect(cap).toBeChecked()
  await cap.uncheck()
  await expect(limit).toHaveValue('2048')
  await limit.fill('777')
  await limit.press('Enter')
  await ask(page, 'Опиши принципы передачи')
  await saved(page)
  expect(app.calls[0].limit).toBe(777)
  await options(page)
  await power.selectOption('balanced')
  await expect(cap).toBeChecked()
  await expect(limit).toHaveValue('128')
})

test('reply slider selects instructions and permits a separate per-request token budget', async ({
  page,
  app,
}) => {
  await enter(page, app.url)
  await options(page)
  const slider = page.getByRole('slider', { name: 'Длина ответа' })
  const limit = page.getByRole('spinbutton', { name: 'Лимит токенов' })
  await expect(limit).toHaveValue('2048')
  await page.selectOption('#model', 'ollama:local')
  await expect(limit).toHaveValue('2048')
  await slider.press('ArrowRight')
  await expect(limit).toHaveValue('256')
  await slider.press('ArrowRight')
  await expect(limit).toHaveValue('1024')
  await slider.press('End')
  await expect(limit).toHaveValue('4096')
  await expect(slider).toHaveAttribute('aria-valuetext', /Подробно/)
  await page.fill('#input', 'Что такое RS-485?')
  await options(page)
  await limit.fill('1500')
  await limit.press('Enter')
  await expect(page.locator('#input')).toBeFocused()
  expect(app.calls).toHaveLength(0)
  await page.click('#send')
  await saved(page)
  expect(app.calls[0].limit).toBe(1500)
  expect(app.calls[0].messages[0].content).toContain('подробно')
  await options(page)
  await limit.fill('')
  await limit.blur()
  await expect(limit).toHaveValue('4096')
  await slider.press('Home')
  await limit.fill('777')
  await ask(page, 'Пример')
  await saved(page)
  expect(app.calls[1].limit).toBe(777)
  expect(app.calls[1].messages[0].content).not.toContain('подробно')
  await options(page)
  await slider.press('End')
  await expect(limit).toHaveValue('4096')
  for (const width of [320, 375, 430, 500, 768, 1120, 1440]) {
    await page.setViewportSize({ width, height: 820 })
    await expect(slider).toBeInViewport({ ratio: 1 })
    await expect(limit).toBeInViewport({ ratio: 1 })
    await expect(page.locator('#send')).toBeInViewport({ ratio: 1 })
    expect(await page.locator('#bar').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  }
})

test('custom Matrix colors and font weight persist per theme with an independent reset', async ({
  page,
  app,
}) => {
  app.seed(1)
  await enter(page, app.url)
  await page.click('.tree .title')
  await expect(page.locator('article.answer .content')).toBeVisible()
  await page.fill('#input', 'Черновик')
  await expect(page.locator('#input')).toHaveValue('Черновик')
  await page.click('#settings')
  const pick = (name: string) => page.locator('#swatches [data-theme="' + name + '"]').click()
  const color = page.getByLabel('Цвет текста', { exact: true })
  const saturation = page.getByRole('slider', { name: 'Насыщенность цвета' })
  const weight = page.getByRole('slider', { name: 'Толщина шрифта' })
  await pick('matrix')
  await expect(color).toHaveValue('#83ed9d')
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(0, 0, 0)')
  await color.fill('#ff8800')
  await saturation.press('Home')
  await expect(color).toHaveValue('#808080')
  await saturation.press('End')
  await expect(color).toHaveValue('#ff8800')
  await weight.press('End')
  await expect(page.locator('.text-preview')).toHaveCSS('font-weight', '700')
  await expect(page.locator('.answer .content')).toHaveCSS('font-weight', '700')
  const ink = (selector: string) => page.locator(selector).evaluate((el) => getComputedStyle(el).color)
  expect(await ink('.text-preview')).toBe(await ink('.answer .content'))
  expect(await ink('#preferencesTitle')).toBe(await ink('.text-preview'))
  expect(await ink('.text-options label.color-option')).toBe(await ink('.text-preview'))
  await expect(page.locator('#preferences')).toHaveCSS('font-weight', '700')
  await expect(page.locator('#preferences')).toHaveCSS('background-color', 'rgb(3, 11, 6)')
  await pick('light')
  await expect(weight).toHaveValue('400')
  await color.fill('#123456')
  await pick('matrix')
  await expect(weight).toHaveValue('700')
  await page.keyboard.press('Escape')
  await expect(page.locator('#input')).toHaveValue('Черновик')
  await expect(page.locator('#input')).toHaveCSS('font-weight', '700')
  await expect.poll(() => page.evaluate(() => localStorage.getItem('kepos.native.theme'))).toBe('matrix')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'matrix')
  await expect(page.locator('#input')).toHaveCSS('font-weight', '700')
  await page.click('#settings')
  await expect(color).toHaveValue('#ff8800')
  await page.getByRole('button', { name: 'Сбросить тему' }).click()
  await expect(weight).toHaveValue('400')
  await expect(color).toHaveValue('#83ed9d')
  await pick('light')
  await expect(color).toHaveValue('#123456')
  await page.setViewportSize({ width: 320, height: 620 })
  expect(await page.locator('#preferences').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  await expect(page.getByRole('button', { name: 'Матрица' })).toBeInViewport()
  expect(app.calls).toHaveLength(0)
})

test('preview reads one tree at a time without navigating or losing a draft', async ({ page, app }) => {
  const id = app.seed(10, 'Десять вопросов')
  app.seed(1, 'Вторая беседа')
  await enter(page, app.url)
  await page.fill('#input', 'Черновик в другом чате')
  const url = page.url()
  await page.click('#openGarden')
  const preview = page.locator('.garden-preview')
  const long = page.locator('.garden-tree[aria-label="Десять вопросов"]')
  const short = page.locator('.garden-tree[aria-label="Вторая беседа"]')
  await long.click()
  await expect(preview.locator('article')).toHaveCount(8)
  await expect(preview.locator('table')).toHaveCount(8)
  await expect(preview).not.toContainText('К началу')
  await page.getByLabel('Следующие вопросы').click()
  await expect(preview.locator('article')).toHaveCount(2)
  await expect(preview).toContainText('показание датчика 9')
  await short.click()
  await expect(preview.locator('article')).toHaveCount(1)
  await expect(preview).toContainText('Вторая беседа')
  await page.keyboard.press('Escape')
  await expect(preview).toHaveCount(0)
  await expect(page.locator('#garden')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('#input')).toHaveValue('Черновик в другом чате')
  expect(page.url()).toBe(url)
  await page.click('#openGarden')
  await long.dblclick()
  await expect(page.locator('#garden')).toHaveCount(0)
  await expect(page).toHaveURL(new RegExp('chat=' + id + '&branch=root$'))
  expect(app.calls).toHaveLength(0)
})

test('a late preview cannot replace another tree and a failed read can be retried', async ({ page, app }) => {
  const id = app.seed(3, 'Первая')
  app.seed(1, 'Вторая')
  await enter(page, app.url)
  let release!: () => void
  const wait = new Promise<void>((resolve) => {
    release = resolve
  })
  let fail = true
  await page.route('**/read', async (route) => {
    if (route.request().postDataJSON().id === id) {
      await wait
    } else if (fail) {
      fail = false
      return route.fulfill({ status: 400, json: {} })
    }
    await route.continue()
  })
  await page.click('#openGarden')
  await page.locator('.garden-tree[aria-label="Первая"]').click()
  await expect(page.locator('.garden-preview [role=status]')).toBeVisible()
  await page.locator('.garden-tree[aria-label="Вторая"]').click()
  await expect(page.locator('.garden-preview [role=alert]')).toBeVisible()
  await page.getByRole('button', { name: 'Повторить', exact: true }).click()
  await expect(page.locator('.garden-preview article')).toHaveCount(1)
  const late = page.waitForResponse((r) => r.url().endsWith('/read') && r.request().postDataJSON().id === id)
  release()
  await late
  await expect(page.locator('.garden-preview article')).toHaveCount(1)
  await page.getByLabel('Закрыть предпросмотр').click()
  await expect(page.locator('#garden')).toBeVisible()
  expect(app.calls).toHaveLength(0)
})

function seedPruning(app: Awaited<ReturnType<typeof start>>) {
  const id = app.seed(2, 'Исходный чат')
  const data = app.read(id)
  const anchor = { parent: 'root', at: 't0', side: 'answer', start: 0, quote: 'Разберём' }
  data.branches = [
    { ...anchor, id: 'a', title: 'Тест' },
    { ...anchor, id: 'b', title: 'Подветка', folder: 'a' },
    { ...anchor, id: 'c', title: 'Соседняя' },
  ]
  for (const branch of data.branches)
    data.turns.push({
      id: 'q' + branch.id,
      branch: branch.id,
      question: branch.title + '?',
      answer: 'Ответ ' + branch.id,
      model: 'llama',
    })
  data.notes.push({ ...anchor, id: 'child-note', at: 'qb', parent: '', text: 'Только в подветке' })
  app.save(data)
  return id
}

test('a pending branch cut refuses a newly attached note and an equal-count question replacement', async ({
  app,
  page,
}) => {
  const id = seedPruning(app)
  await enter(page, app.url)
  await page.locator('.tree .title', { hasText: 'Подветка' }).click()
  await expect(page).toHaveURL(/branch=b$/)
  for (const replace of [false, true]) {
    const preview = page.waitForResponse((response) => response.url().endsWith('/graph'))
    await page.locator('.branch-bar .prune').click()
    await preview
    const current = app.read(id)
    if (replace) {
      current.turns.find((t: { id: string }) => t.id === 'qb').id = 'replacement'
      for (const n of current.notes) if (n.at === 'qb') n.at = 'replacement'
    } else {
      current.notes.push({ ...current.notes.at(-1), id: 'later', text: 'Из другой вкладки' })
    }
    app.save(current)
    await page.click('#apply')
    await expect(page.locator('#feedback')).not.toBeEmpty()
    expect(app.read(id)).toEqual(current)
    await page.click('#cancel')
  }
  expect(app.calls).toHaveLength(0)
})

test('garden archive survives reload, excludes message search and restores the entire tree', async ({
  page,
  app,
}) => {
  const id = seedPruning(app)
  const original = app.read(id)
  await enter(page, app.url)
  await page.locator('.tree .title').first().click()
  await expect(page.locator('#feed article.answer')).toHaveCount(2)
  await page.fill('#input', 'Мой черновик')
  await page.click('#openGarden')
  const tree = page.locator('.garden-tree')
  const menu = page.locator('.garden-menu')
  await tree.click({ button: 'right' })
  await expect(menu.locator('strong')).toHaveText('Исходный чат')
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await expect(page.locator('#garden')).toBeVisible()
  await tree.click({ button: 'right' })
  await menu.getByText('В архив').click()
  await expect(tree).toHaveCount(0)
  await expect(page.locator('.garden-archive')).toHaveText('Архив · 1')
  await page.click('.garden-archive')
  await tree.click()
  await expect(page.locator('.garden-preview article')).toHaveCount(2)
  await page.click('.garden-details .primary')
  await expect(tree).toHaveCount(0)
  await page.click('.garden-archive')
  await tree.dblclick()
  await expect(page.locator('#input')).toHaveValue('Мой черновик')
  await page.click('#openGarden')
  await page.click('.garden-more')
  await menu.getByText('В архив').click()
  await expect(tree).toHaveCount(0)
  await page.reload()
  await expect(page.locator('#openSearch')).toBeVisible()
  await expect(page.locator('.tree')).toHaveCount(0)
  await page.click('#openSearch')
  await page.fill('#messageSearch input', 'Подветка')
  await expect(page.locator('#messageSearch [role=status]')).toHaveText('Нет совпадений.')
  await page.click('#messageSearch .close')
  await page.click('#openGarden')
  await page.click('.garden-archive')
  await page.setViewportSize({ width: 375, height: 760 })
  await page.click('.garden-more')
  await menu.getByText('Вернуть в сад').click()
  await expect(tree).toHaveCount(0)
  expect(app.read(id)).toEqual(original)
  expect(app.calls).toHaveLength(0)
})

test('garden context menu deletes only the reviewed tree in 3D or the archive', async ({ page, app }) => {
  seedPruning(app)
  const other = app.seed(1, 'Сохранить')
  await enter(page, app.url)
  await page.click('#openGarden')
  await page.getByText('3D · по дням').click()
  const menu = page.locator('.garden-menu')
  const tree = page.locator('.space-tree[aria-label="Исходный чат"]')
  await tree.click({ button: 'right' })
  await menu.getByText('Удалить всё дерево', { exact: false }).click()
  await expect(page.locator('#snippet')).toHaveText('Исходный чат')
  await expect(page.locator('#caption')).toContainText('Ответвлений 3')
  await page.click('#cancel')
  expect(app.count()).toBe(2)
  await tree.click({ button: 'right' })
  await menu.getByText('В архив').click()
  await expect(tree).toHaveCount(0)
  await page.click('.garden-archive')
  await page.locator('.garden-tree').click({ button: 'right' })
  await menu.locator('.garden-delete').click()
  await page.click('#apply')
  await expect(page.locator('#action')).toHaveCount(0)
  await expect(page.locator('.garden-tree')).toHaveCount(0)
  await page.click('.garden-archive')
  await expect(page.locator('.garden-tree')).toHaveText('Сохранить')
  expect(app.count()).toBe(1)
  expect(app.read(other).id).toBe(other)
  expect(app.calls).toHaveLength(0)
})

test('garden rejects deletion after another client adds a question and allows a fresh review', async ({
  page,
  app,
}) => {
  const id = app.seed(1, 'Черновик')
  await enter(page, app.url)
  await page.click('#openGarden')
  await page.click('.garden-more')
  await page.click('.garden-delete')
  const chat = app.read(id)
  chat.turns.push({ ...chat.turns[0], id: 'second', question: 'Добавлено с телефона' })
  app.save(chat)
  await page.click('#apply')
  await expect(page.locator('#action #feedback')).not.toBeEmpty()
  expect(app.count()).toBe(1)
  await page.click('#cancel')
  await page.click('.garden-more')
  await page.click('.garden-delete')
  await expect(page.locator('#caption')).toContainText('Вопросов 2')
  await page.click('#apply')
  await expect(page.locator('#action')).toHaveCount(0)
  await expect(page.locator('.garden-tree')).toHaveCount(0)
  expect(app.count()).toBe(0)
})

test('garden scissors preview the exact subtree and can cancel or remove it while keeping the parent draft', async ({
  page,
  app,
}) => {
  const id = seedPruning(app)
  const data = app.read(id)
  data.topics = [
    { title: 'Датчики', turns: ['t0', 't1', 'qc'] },
    { title: 'Пример', turns: ['qa', 'qb'] },
  ]
  app.save(data)
  const original = app.read(id)
  await enter(page, app.url)
  await page.locator('.tree .title').first().click()
  await expect(page.locator('#feed article.answer')).toHaveCount(2)
  await page.fill('#input', 'Черновик основной беседы')
  await page.locator('.tree .title', { hasText: 'Подветка' }).click()
  await expect(page).toHaveURL(/branch=b$/)
  await page.locator('.branch-bar .prune').click()
  await expect(page.locator('#snippet')).toHaveText('Подветка')
  await page.click('#cancel')
  await page.click('#openGarden')
  await page.locator('.garden-tree').click()
  await expect(page.locator('.garden-preview')).toContainText('Ответ b')
  const choice = page.getByLabel('Ветка беседы', { exact: true })
  await choice.selectOption('root')
  await expect(page.locator('#garden .prune')).toHaveCount(0)
  await choice.selectOption('a')
  await page.locator('#garden .prune').click()
  await expect(page.locator('#snippet')).toHaveText('Тест')
  await expect(page.locator('#caption')).toContainText('(2)')
  await expect(page.locator('#caption')).toContainText('Темы и метки, созданные по удалённым вопросам')
  await page.locator('.cut-branches summary').click()
  await expect(page.locator('.cut-branches li')).toHaveText(['Подветка'])
  await page.keyboard.press('Escape')
  await expect(page.locator('#garden')).toBeVisible()
  expect(app.read(id)).toEqual(original)
  await page.locator('#garden .prune').click()
  await page.click('#apply')
  await expect(page.locator('#action')).toHaveCount(0)
  await expect(choice).toHaveValue('root')
  await expect(choice.locator('option')).toHaveCount(2)
  await expect(page.locator('.garden-preview')).toContainText('показание датчика')
  await page.locator('#garden .close').click()
  await expect(page).toHaveURL(/branch=root$/)
  await expect(page.locator('#input')).toHaveValue('Черновик основной беседы')
  const savedData = app.read(id)
  expect(savedData.topics).toEqual([data.topics[0]])
  expect(savedData.branches.map((b: { id: string }) => b.id)).toEqual(['c'])
  expect(savedData.turns.map((t: { id: string }) => t.id)).toEqual(['t0', 't1', 'qc'])
  expect(savedData.notes.map((n: { id: string }) => n.id)).toEqual(['first'])
  expect(app.calls).toHaveLength(0)
})

test('map deletion protects fork points and selects the next question after removing a pair', async ({
  page,
  app,
}) => {
  const id = seedPruning(app)
  const data = app.read(id)
  data.turns.push({ ...data.turns[1], id: 'later', question: 'Следующий вопрос?' })
  app.save(data)
  await enter(page, app.url)
  await page.locator('.tree .title').first().click()
  await page.click('#openMap')
  const remove = page.locator('.map-reader .delete-turn')
  await page.locator('.map-step').filter({ hasText: 'датчика 0?' }).click()
  await remove.click()
  await expect(page.locator('.map-turn-notice')).toContainText('отходит ветка')
  await expect(page.locator('#action')).toHaveCount(0)
  await page.locator('.map-step').filter({ hasText: 'датчика 1?' }).click()
  await remove.click()
  await expect(page.locator('#snippet')).toContainText('датчика 1?')
  await page.click('#cancel')
  expect(app.read(id)).toEqual(data)
  await remove.click()
  await page.click('#apply')
  await expect(page.locator('.map-step')).toHaveCount(5)
  await expect(page.locator('.map-reader h3')).toHaveText('Следующий вопрос?')
  expect(app.read(id).branches).toEqual(data.branches)
  await page.keyboard.press('Escape')
  await expect(page.locator('article.user')).toHaveCount(2)
  await expect(page.locator('#messages')).not.toContainText('датчика 1?')
})

test('3D map deletion keeps an empty fork and the root draft, including when a note has replies', async ({
  page,
  app,
}) => {
  const id = seedPruning(app)
  const data = app.read(id)
  data.notes.push({ ...data.notes.at(-1), id: 'reply', parent: 'child-note', text: 'Комментарий' })
  app.save(data)
  await enter(page, app.url)
  await page.locator('.tree .title').first().click()
  await expect(page).toHaveURL(/branch=root$/)
  await expect(page.locator('article.user')).toHaveCount(2)
  await page.fill('#input', 'Черновик родителя')
  await page.click('#openMap')
  await expect(page.locator('#input')).toHaveValue('Черновик родителя')
  await page.getByRole('button', { name: 'Дерево 3D' }).click()
  await page.locator('.tree-leaf[aria-label="Подветка?"]').click()
  await page.mouse.move(10, 10)
  await page.locator('.map-reader .delete-turn').click()
  await expect(page.locator('#snippet')).toHaveText('Подветка?')
  await expect(page.locator('#caption')).toContainText('выделения (2)')
  await expect(page.locator('#caption')).toContainText('Ветка сохранится')
  await page.click('#apply')
  await expect(page.locator('.map-reader h3')).toHaveText('Ветка без вопросов')
  await expect(page.locator('.map-reader .delete-turn')).toHaveCount(0)
  await expect(page.locator('.tree-leaf[aria-label="Подветка?"]')).toHaveCount(0)
  const saved = app.read(id)
  expect(saved.branches).toEqual(data.branches)
  expect(saved.turns.map((t: { id: string }) => t.id)).toEqual(['t0', 't1', 'qa', 'qc'])
  expect(saved.notes.map((n: { id: string }) => n.id)).toEqual(['first'])
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/branch=root$/)
  await expect(page.locator('#input')).toHaveValue('Черновик родителя')
})

test('map deletion of an inherited question keeps the reader on the fork and rejects changed notes', async ({
  page,
  app,
}) => {
  const id = seedPruning(app)
  const data = app.read(id)
  for (const branch of data.branches) branch.at = 't1'
  app.save(data)
  await enter(page, app.url)
  await page.locator('.tree .title', { hasText: 'Соседняя' }).click()
  await expect(page).toHaveURL(/branch=c$/)
  await expect(page.locator('article.user')).toHaveCount(3)
  await page.fill('#input', 'Останусь в ветке')
  await page.click('#openMap')
  await page.locator('.map-step').filter({ hasText: 'датчика 0?' }).click()
  const remove = page.locator('.map-reader .delete-turn')
  await remove.click()
  await expect(page.locator('#snippet')).toContainText('датчика 0?')
  const changed = app.read(id)
  changed.notes[0].id = 'replaced'
  app.save(changed)
  await page.click('#apply')
  await expect(page.locator('#feedback')).not.toBeEmpty()
  expect(app.read(id)).toEqual(changed)
  await page.click('#cancel')
  await page.keyboard.press('Escape')
  await page.click('#openMap')
  await remove.click()
  await expect(page.locator('#snippet')).toContainText('датчика 0?')
  await page.click('#apply')
  await expect(page.locator('.map-step')).toHaveCount(4)
  await page.keyboard.press('Escape')
  await expect(page.locator('article.user')).toHaveCount(2)
  await expect(page.locator('#messages')).not.toContainText('датчика 0?')
  await expect(page).toHaveURL(/branch=c$/)
  await expect(page.locator('#input')).toHaveValue('Останусь в ветке')
})

test('map deletion of the last pair requires explicit chat deletion and closes the map', async ({
  page,
  app,
}) => {
  app.seed(1)
  await enter(page, app.url)
  await page.locator('.tree .title').first().click()
  await page.click('#openMap')
  await page.locator('.map-reader .delete-turn').click()
  await expect(page.locator('#apply')).toHaveText('Удалить беседу')
  await page.click('#apply')
  await expect(page.locator('#conversationMap')).toHaveCount(0)
  await expect(page.locator('article.user')).toHaveCount(0)
  expect(app.count()).toBe(0)
})

test('3D scissors prune only a pinned fork and refresh the open map without leaving the parent chat', async ({
  page,
  app,
}) => {
  seedPruning(app)
  await enter(page, app.url)
  await page.locator('.tree .title').first().click()
  await page.click('#openMap')
  await expect(page.locator('.map-step')).toHaveCount(5)
  await expect(page.locator('#conversationMap .prune')).toHaveCount(0)
  await page.getByRole('button', { name: 'Дерево 3D' }).click()
  await page.locator('.tree-leaf[aria-label="Тест?"]').click()
  await page.mouse.move(10, 10)
  await page.locator('.map-actions .prune').click()
  await expect(page.locator('#snippet')).toHaveText('Тест')
  await page.click('#apply')
  await expect(page.locator('.tree-leaf')).toHaveCount(3)
  await expect(page.locator('.map-actions .prune')).toHaveCount(0)
  await expect(page.locator('.map-reader h3')).toContainText('датчика 0')
  await page.keyboard.press('Escape')
  await expect(page.locator('.tree .title')).toHaveText(['Исходный чат', 'Соседняя'])
  await expect(page).toHaveURL(/branch=root$/)
  expect(app.calls).toHaveLength(0)
})

test('project labels keep chats in history, include their forks and still filter the garden', async ({
  page,
  app,
}) => {
  seedPruning(app)
  await enter(page, app.url)
  await page.getByRole('button', { name: 'Новый проект' }).click()
  await page.fill('#value', 'Электроника')
  await page.press('#value', 'Enter')
  const folder = page.locator('#sessions .project')
  await expect(folder).toContainText('Электроника')
  await page.getByLabel('Новая беседа в проекте «Электроника»').click()
  await expect(page.locator('.project-badge')).toHaveText('Электроника')
  await ask(page, 'Как работает Modbus?')
  await saved(page)
  await expect(page.locator('#sessions .chat-project')).toHaveText(['Электроника'])
  await expect(page.locator('#sessions .tree')).toHaveCount(5)
  expect(JSON.stringify(app.calls)).not.toContain('Электроника')
  await page.reload()
  await expect(page.locator('#sessions .chat-project')).toHaveText(['Электроника'])
  await expect(page.locator('#sessions .tree')).toHaveCount(5)
  await page.locator('.tree').filter({ hasText: 'Исходный чат' }).locator('.menu').click()
  await page.click('#moveProject')
  await page.selectOption('#value', { label: 'Электроника' })
  await page.click('#apply')
  await expect(page.locator('#sessions .chat-project')).toHaveText(['Электроника', 'Электроника'])
  await expect(page.locator('#sessions .tree')).toHaveCount(5)
  await page.click('.folder-name')
  await expect(page.locator('.folder-name')).toHaveAttribute('aria-pressed', 'true')
  await page.fill('#search', 'Подветка')
  await expect(page.locator('#sessions .tree')).toHaveCount(4)
  await page.fill('#search', '')
  await page.getByLabel('Настройки проекта «Электроника»').click()
  await page.fill('#value', 'Протоколы')
  await page.click('#apply')
  await expect(page.locator('.project-badge')).toHaveText('Протоколы')
  await page.click('#fresh')
  await expect(page.locator('.project-badge')).toHaveCount(0)
  await ask(page, 'Отдельный вопрос')
  await saved(page)
  await page.click('#openGarden')
  const garden = page.getByLabel('Проект в саду')
  await garden.selectOption({ label: 'Протоколы' })
  await expect(page.locator('.garden-tree')).toHaveCount(2)
  await page.getByRole('button', { name: '3D · по дням' }).click()
  await expect(page.locator('.space-tree')).toHaveCount(2)
  await garden.selectOption({ label: 'Без проекта' })
  await expect(page.locator('.space-tree')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await page.getByLabel('Настройки проекта «Протоколы»').click()
  await page.click('#remove')
  await expect(page.locator('#caption')).toContainText('сохранятся')
  await page.click('#apply')
  await expect(folder).toHaveCount(0)
  await expect(page.locator('.tree')).toHaveCount(6)
  await page.reload()
  await expect(page.locator('.tree')).toHaveCount(6)
  expect(app.calls).toHaveLength(2)
})

test('drag changes a label without moving a chat or losing the selected fork and draft', async ({
  page,
  app,
}) => {
  const id = seedPruning(app)
  await enter(page, app.url)
  for (const name of ['Физика', 'Электроника']) {
    await page.click('.new-project')
    await page.fill('#value', name)
    await page.click('#apply')
    await expect(page.locator('#action')).toHaveCount(0)
  }
  const folder = (name: string) =>
    page.locator('.project').filter({ has: page.locator('.folder-name', { hasText: name }) })
  const first = folder('Физика'),
    second = folder('Электроника')
  const root = page.locator('#sessions').getByRole('button', { name: 'Исходный чат', exact: true })
  const fork = page.locator('#sessions').getByRole('button', { name: 'Подветка', exact: true })
  await fork.click()
  await expect(page).toHaveURL(/branch=b$/)
  await expect(fork).toHaveAttribute('draggable', 'false')
  await expect(root).toHaveAttribute('draggable', 'true')
  await page.fill('#input', 'Мой черновик')
  const moves: string[] = []
  page.on('request', (req) => {
    if (req.url().endsWith('/projects')) moves.push(req.postDataJSON().id)
  })
  await root.dragTo(first.locator('.folder-name'))
  await expect(first.locator('small')).toHaveText('1')
  await expect(page.locator('#sessions .tree')).toHaveCount(4)
  await expect(page.locator('.project-badge')).toHaveText('Физика')
  await root.dragTo(first.locator('.folder-name'))
  await root.dragTo(second.locator('.folder-name'))
  await expect(second.locator('small')).toHaveText('1')
  await expect(page.locator('#sessions .chat-project')).toHaveText('Электроника')
  await expect(page.locator('.project-badge')).toHaveText('Электроника')
  await expect(page.locator('#input')).toHaveValue('Мой черновик')
  await expect(page).toHaveURL(/branch=b$/)
  expect(moves).toHaveLength(2)
  expect(app.read(id).project).toBe(moves[1])
  await page.reload()
  await expect(second.locator('small')).toHaveText('1')
  await expect(page.locator('#sessions .chat-project')).toHaveText('Электроника')
  await root.dragTo(page.locator('#sessions .unassigned'))
  await expect(page.locator('#sessions .chat-project')).toHaveCount(0)
  await expect(page.locator('#sessions .tree')).toHaveCount(4)
  await expect(page.locator('.project-badge')).toHaveCount(0)
  expect(moves).toHaveLength(3)
  expect(app.read(id).project).toBeUndefined()
  expect(app.calls).toHaveLength(0)
})

test('drag during search reveals hidden projects, highlights only the destination and allows cancellation', async ({
  page,
  app,
}) => {
  app.seed(1, 'Математика')
  await enter(page, app.url)
  await page.click('.new-project')
  await page.fill('#value', 'Учёба')
  await page.click('#apply')
  // Search is always present, even while the project write is still pending.
  await expect(page.locator('#action')).toHaveCount(0)
  await expect(page.locator('.folder-name')).toContainText('Учёба')
  await page.fill('#search', 'Математика')
  const root = page.locator('.tree .title')
  const folder = page.locator('.folder-name')
  await expect(folder).toHaveCount(0)
  async function drag() {
    const box = (await root.boundingBox())!
    await page.mouse.move(box.x + 20, box.y + 10)
    await page.mouse.down()
    await page.mouse.move(box.x + 40, box.y + 10, { steps: 4 })
    await expect(folder).toBeVisible()
    const dest = (await folder.boundingBox())!
    // A fast pass over the folder icon may only emit dragenter before release.
    await page.mouse.move(dest.x + 34, dest.y + 16)
    await expect(page.locator('.project')).toHaveAttribute('data-drop', 'over')
  }
  await drag()
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(folder).toHaveCount(0)
  await expect(page.locator('#search')).toHaveValue('Математика')
  await drag()
  await page.mouse.up()
  await expect(page.locator('#sessions .chat-project')).toHaveText('Учёба')
  await expect(root).toHaveText('Математика')
  await expect(page.locator('#search')).toHaveValue('Математика')
  await expect(page.locator('#feed article')).toHaveCount(0)
  await root.click()
  await expect(page.locator('#feed article.answer')).toHaveCount(1)
})

test('rejected project drops leave the original chat available for retry', async ({ page, app }) => {
  const id = app.seed(1, 'Без изменений')
  const original = app.read(id)
  await enter(page, app.url)
  await page.click('.new-project')
  await page.fill('#value', 'Работа')
  await page.click('#apply')
  const root = page.locator('#sessions .title')
  const folder = page.locator('.folder-name')
  await page.route(
    '**/projects',
    (route) => route.fulfill({ status: 400, json: { error: 'Проект недоступен' } }),
    { times: 1 },
  )
  await root.dragTo(folder)
  await expect(page.locator('#sessions [role="alert"]')).toHaveText('Проект недоступен')
  await expect(page.locator('#sessions .chat-project')).toHaveCount(0)
  expect(app.read(id)).toEqual(original)
  await root.dragTo(folder)
  await expect(page.locator('#sessions .chat-project')).toHaveText('Работа')
  await expect(root).toHaveText('Без изменений')
  await expect(page.locator('#sessions [role="alert"]')).toHaveCount(0)
})

test('reflection filters span projects and the garden without changing chat files', async ({ page, app }) => {
  const project = randomUUID()
  app.projects([{ id: project, name: 'Лаборатория' }])
  const seed = (title: string, topics: unknown[], folder?: string) => {
    const id = app.seed(2, title)
    app.save({ ...app.read(id), topics, project: folder, createdAt: folder ? 1000 : 2000 })
    const data = app.read(id)
    return () => expect(app.read(id)).toEqual(data)
  }
  const unchanged = seed(
    'Датчики',
    [
      { title: 'Порты', turns: ['t0'], category: 'Электроника', type: 'Сравнение', tags: ['Modbus'] },
      { title: 'Измерения', turns: ['t1'], category: 'электроника', tags: ['MODBUS'] },
    ],
    project,
  )
  seed('Протоколы', [
    { title: 'Кабель', turns: ['t0', 't1'], category: 'Электроника', type: 'Практика', tags: ['modbus'] },
  ])
  seed('Древний мир', [{ title: 'Школа Эпикура', turns: ['t0', 't1'] }])
  app.seed(1, 'Новая тема')
  await enter(page, app.url)
  const filter = page.getByLabel('Категории в истории')
  const titles = page.locator('#sessions .tree .title')
  await expect(filter.locator('optgroup[label="Категории"] option')).toHaveText(['Электроника · 2'])
  await page.locator('.quick-categories button').click()
  await expect(titles).toHaveText(['Протоколы', 'Датчики'])
  await page.locator('.folder-name').click()
  await expect(titles).toHaveText(['Датчики'])
  await expect(filter).toHaveValue('categories/электроника')
  await page.fill('#search', 'дат')
  await expect(titles).toHaveText(['Датчики'])
  await page.fill('#search', '')
  await filter.selectOption('types/сравнение')
  await expect(titles).toHaveText(['Датчики'])
  await filter.selectOption('tags/modbus')
  await page.locator('.history-scope button').first().click()
  await expect(titles).toHaveText(['Протоколы', 'Датчики'])
  await page.click('#openGarden')
  const garden = page.getByLabel('Категории в саду')
  await expect(garden).toHaveValue('tags/modbus')
  await expect(page.locator('.garden-tree')).toHaveCount(2)
  await page.getByLabel('Проект в саду').selectOption(project)
  await expect(page.locator('.garden-tree')).toHaveAttribute('aria-label', 'Датчики')
  await page.getByLabel('Проект в саду').selectOption('')
  await garden.selectOption('tags/школа эпикура')
  await page.getByRole('button', { name: '3D · по дням' }).click()
  await expect(page.locator('.space-tree')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(titles).toHaveText(['Древний мир'])
  await filter.selectOption('pending')
  await expect(titles).toHaveText(['Новая тема'])
  await page.getByLabel('Сбросить фильтр').click()
  await expect(filter).toHaveValue('')
  expect(app.calls).toHaveLength(0)
  unchanged()
})

test('incremental reflection only offers the unassigned part and leaves the old classification in place', async ({
  page,
  app,
}) => {
  const id = app.seed(3, 'Частичный разбор')
  const chat = app.read(id)
  chat.topics = [{ title: 'Обмен по Modbus', category: 'Электроника', tags: ['RS-485'], turns: ['t0', 't1'] }]
  app.save(chat)
  app.seed(1, 'Пока не разбирали')
  let calls = 0
  page.on('request', (req) => {
    if (req.url().endsWith('/reflect')) calls++
  })
  await enter(page, app.url)
  const filter = page.getByLabel('Категории в истории')
  await filter.selectOption('updates')
  await expect(page.locator('#sessions .title')).toHaveText(['Частичный разбор'])
  await page.locator('#sessions .title').click()
  await page.click('#openMap')
  await page.getByRole('button', { name: 'Дополнить · +1' }).click()
  await expect(page.locator('.reflect-setup')).toContainText('только новые вопросы')
  await page.getByRole('button', { name: 'Разобрать новые' }).click()
  const done = page.getByRole('button', { name: 'Всё разобрано' })
  await expect(done).toBeDisabled()
  await expect(page.getByLabel('Перейти к теме').locator('option')).toHaveText(['Обмен по Modbus · 3'])
  await page.keyboard.press('Escape')
  await expect(filter).toHaveValue('')
  await expect(filter.locator('option[value="updates"]')).toHaveCount(0)
  await page.click('#openMap')
  await expect(done).toBeDisabled()
  expect(calls).toBe(1)
  expect(app.read(id).topics).toMatchObject([{ ...chat.topics[0], turns: ['t0', 't1', 't2'] }])
})

test('SQLite search jumps to a matching answer in a fork and excludes annotations', async ({ page, app }) => {
  const id = seedPruning(app)
  const data = app.read(id)
  data.turns[3].answer = 'Уникальная выдержка про Modbus'
  app.save(data)
  await enter(page, app.url)
  await page.click('#openSearch')
  const input = page.getByLabel('Текст сообщения')
  await input.fill('Только в подветке')
  await expect(page.locator('#messageSearch [role=status]')).toHaveText('Нет совпадений.')
  await input.fill('выдер mod')
  await expect(page.locator('.search-hit')).toContainText('Уникальная выдержка')
  await page.click('.search-hit')
  await expect(page).toHaveURL(/branch=b&turn=qb&side=answer/)
  await expect(page.getByText('Уникальная выдержка про Modbus', { exact: true })).toBeVisible()
  expect(app.calls).toHaveLength(0)
})

test('directions combine activity, subject and tags across the garden and history without inference', async ({
  page,
  app,
}) => {
  const seed = (n: number, title: string, question: string, topics: unknown[] = []) => {
    const chat = app.read(app.seed(n, title))
    app.save({ ...chat, turns: chat.turns.map((t: { question: string }) => ({ ...t, question })), topics })
  }
  seed(3, 'Порты', 'Как работает Modbus?', [{ title: 'Интерфейс RS-485', turns: ['t0'] }])
  seed(2, 'Код', 'Что такое Python?')
  seed(4, 'Лаборатория', 'Сравни RS-485 и RS-232')
  seed(1, 'Наука', 'Объясни интеграл')
  await page.setViewportSize({ width: 1280, height: 820 })
  await enter(page, app.url)
  await page.click('#openGarden')
  const overview = page.locator('.directions')
  const pick = (name: string) => overview.locator('button').filter({ hasText: name })
  await expect(pick('Электроника').locator('small')).toHaveText('7')
  await pick('Образование').click()
  await expect(pick('Электроника').locator('small')).toHaveText('3')
  await pick('Технологии').click()
  await expect(page.locator('.garden-tree')).toHaveCount(2)
  await pick('Электроника').click()
  await expect(page.locator('.garden-count')).toContainText('1 / 4 · вопросов 3')
  await page.getByLabel('Категории в саду').selectOption('tags/интерфейс rs-485')
  await page.getByRole('button', { name: '3D · по дням' }).click()
  await expect(page.locator('.space-tree')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(page.locator('#sessions .tree .title')).toHaveText(['Порты'])
  await page.getByLabel('Сбросить фильтр').click()
  await page.click('#openGarden')
  await page.locator('.garden-tree[aria-label="Код"]').click()
  await page.getByLabel('Изменить направления').click()
  await page.keyboard.press('Escape')
  await expect(page.locator('#garden')).toBeVisible()
  await page.getByLabel('Изменить направления').click()
  await page.getByLabel('Своя область').fill('Робототехника')
  await page.locator('#editDirections .primary').click()
  await expect(pick('Робототехника')).toBeVisible()
  await pick('Робототехника').click()
  await expect(page.locator('.garden-tree')).toHaveAttribute('aria-label', 'Код')
  await page.setViewportSize({ width: 375, height: 810 })
  await expect(overview).toBeHidden()
  await page.locator('.toggle-directions').click()
  await pick('Робототехника').click()
  await expect(overview).toBeHidden()
  await page.getByLabel('Изменить направления').click()
  await page.getByRole('button', { name: 'Вернуть автоопределение' }).click()
  await expect(page.locator('#editDirections')).toHaveCount(0)
  await expect(page.locator('#garden option[value="area/робототехника"]')).toHaveCount(0)
  expect(app.calls).toHaveLength(0)
})

test('garden wind bends crowns only, respects reduced motion and toggles without resetting the camera', async ({
  page,
  app,
}) => {
  app.seed(11, 'Ветер в саду')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await enter(page, app.url)
  await page.click('#openGarden')
  const toggle = page.getByRole('button', { name: 'Ветер', exact: true })
  const stem = page.locator('.garden-tree path').first()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await expect(stem).toHaveAttribute('d', /^M/)
  const initial = await stem.getAttribute('d')
  await expect(stem).not.toHaveAttribute('d', initial!)
  await toggle.click()
  const rest = await stem.getAttribute('d')
  await page.keyboard.press('Escape')
  await page.click('#openGarden')
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await expect(stem).toHaveAttribute('d', rest!)
  await page.getByRole('button', { name: '3D · по дням' }).click()
  await page.getByLabel('Приблизить сад').click()
  const tree = page.locator('.space-tree')
  const fruit = tree.locator('.fruit')
  await expect(fruit).toHaveAttribute('d', /^M/)
  const base = await tree.getAttribute('transform')
  const soil = await tree.locator('.soil').getAttribute('transform')
  const neutral = await fruit.getAttribute('d')
  await toggle.click()
  await expect(fruit).not.toHaveAttribute('d', neutral!)
  await expect(tree).toHaveAttribute('transform', base!)
  await expect(tree.locator('.soil')).toHaveAttribute('transform', soil!)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await expect(fruit).toHaveAttribute('d', neutral!)
  await expect(tree).toHaveAttribute('transform', base!)
  expect(app.calls).toHaveLength(0)
})

test('history reflects an inactive tree without opening it, keeps drafts and marks complete and new questions', async ({
  page,
  app,
}) => {
  const current = app.seed(1, 'Черновик')
  const id = app.seed(9, 'Другой чат')
  const chat = app.read(id)
  const branch = randomUUID()
  chat.branches.push({
    id: branch,
    parent: 'root',
    at: 't0',
    title: 'Ветка',
    side: 'answer',
    start: 0,
    quote: 'Разберём',
  })
  chat.turns[8].branch = branch
  app.save(chat)
  const ids: string[] = []
  page.on('request', (req) => {
    if (req.url().endsWith('/reflect')) ids.push(req.postDataJSON().id)
  })
  await enter(page, app.url)
  const row = (name: string) => page.locator('#sessions .tree').filter({ hasText: name })
  const menu = (name: string) => row(name).locator('.menu').click()
  const mark = row('Другой чат').locator('.reflection-mark')
  await row('Черновик').locator('.title').click()
  await expect(page.locator('.tree.active .title')).toHaveText('Черновик')
  await page.fill('#input', 'Сохранить мысль')
  await menu('Черновик')
  await expect(page.locator('.chat-reflection button')).toBeDisabled()
  await page.click('#cancel')
  await menu('Ветка')
  await expect(page.locator('.chat-reflection')).toHaveCount(0)
  await page.click('#cancel')
  await expect(mark).toHaveCount(0)
  await expect(page.locator('#input')).toHaveValue('Сохранить мысль')
  await menu('Другой чат')
  expect(ids).toEqual([])
  await page.fill('#value', 'Ещё не сохранено')
  await page.getByRole('button', { name: 'Рефлексия', exact: true }).click()
  const done = page.getByRole('button', { name: 'Всё разобрано' })
  await expect(done).toBeDisabled()
  await expect(page.locator('#value')).toHaveValue('Ещё не сохранено')
  await page.click('#cancel')
  await expect(mark).toHaveAttribute('aria-label', 'Рефлексия завершена · тем 3')
  await expect(page.locator('#sessions .reflection-mark')).toHaveCount(1)
  await expect(page.locator('#input')).toHaveValue('Сохранить мысль')
  await expect(page.locator('.tree.active .title')).toHaveText('Черновик')
  expect(app.read(current).topics).toEqual([])
  expect(app.read(id).topics).toHaveLength(3)
  expect(ids).toEqual([id])
  const updated = app.read(id)
  updated.turns.push({ ...updated.turns[8], id: 't9', question: 'Ещё один вопрос' })
  app.save(updated)
  await options(page)
  await page.click('#refresh')
  await expect(mark).toHaveAttribute('data-partial', 'true')
  await expect(mark).toHaveAttribute('title', 'Рефлексия · новых вопросов 1')
  await menu('Другой чат')
  await page.setViewportSize({ width: 375, height: 810 })
  expect(await page.locator('#action').evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true)
  await page.getByRole('button', { name: 'Дополнить · +1' }).click()
  await expect(done).toBeDisabled()
  await expect(mark).not.toHaveAttribute('data-partial', 'true')
  expect(ids).toEqual([id, id])
  expect(app.read(id).topics[0].turns).toContain('t9')
})

test('history reflection can be stopped and retried without leaving a false indicator', async ({
  page,
  app,
}) => {
  app.seed(9, 'Проверка')
  await enter(page, app.url)
  await page.click('.menu')
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(
    '**/reflect',
    async (route) => {
      await held
      await route.abort()
    },
    { times: 1 },
  )
  const run = page.getByRole('button', { name: 'Рефлексия', exact: true })
  const request = page.waitForRequest('**/reflect')
  await run.click()
  await request
  const progress = page.getByRole('progressbar', { name: 'Рефлексия' })
  await expect(progress).toBeVisible()
  await expect(progress).not.toHaveAttribute('aria-valuenow')
  await expect(page.locator('.analysis-time')).not.toHaveText('0:00')
  await expect(page.locator('#remove')).toBeDisabled()
  await expect(page.locator('#apply')).toBeDisabled()
  await page.locator('.chat-reflection button').click()
  await expect(progress).toHaveCount(0)
  await expect(run).toBeEnabled()
  release()
  await expect(page.locator('.reflection-mark')).toHaveCount(0)
  await run.click()
  await expect(page.locator('.tree .reflection-mark')).toHaveCount(1)
})

test('temporary chat keeps only its own context and leaves saved conversations and drafts intact', async ({
  page,
  app,
}) => {
  const id = app.seed(1, 'Сохранённое')
  const original = app.read(id)
  await enter(page, app.url)
  await page.click('.tree .title')
  await expect(page.locator('.tree.active')).toHaveCount(1)
  await page.fill('#input', 'Обычный черновик')
  await page.click('#openTemporary')
  const send = async (text: string) => {
    await page.getByLabel('Временное сообщение').fill(text)
    await page.getByLabel('Отправить без сохранения').click()
    await expect(page.getByLabel('Отправить без сохранения')).toBeVisible()
  }
  const temporary = page.waitForRequest('**/temporary')
  await send('Как устроено дерево?')
  expect((await temporary).postDataJSON()).not.toHaveProperty('agent')
  await send('Ещё пример')
  await expect(page.locator('#temporaryChat .answer')).toHaveCount(2)
  expect(app.calls[0].messages).toHaveLength(2)
  expect(app.calls[1].messages).toHaveLength(4)
  expect(app.calls[1].messages[1].content).toBe('Как устроено дерево?')
  await page.keyboard.press('Escape')
  await expect(page.locator('#input')).toHaveValue('Обычный черновик')
  await page.click('#openTemporary')
  await expect(page.locator('.temporary-log article')).toHaveCount(0)
  await send('Сначала')
  expect(app.calls[2].messages).toHaveLength(2)
  expect(app.count()).toBe(1)
  expect(app.read(id)).toEqual(original)
})

test(
  'power modes cap new answers, show live readings and persist per-turn totals',
  { tag: '@sensors' },
  async ({ page, app }) => {
    const id = app.seed(1)
    await enter(page, app.url)
    await page.click('.tree .title')
    await expect(page.locator('.answer')).toHaveCount(1)
    await options(page)
    const mode = page.getByLabel('Режим энергопотребления')
    await mode.selectOption('eco')
    await expect(page.getByLabel('Лимит токенов')).toHaveValue('64')
    await ask(page, 'Проверка энергии')
    const summary = page.locator('.answer-energy button')
    await expect(summary).toHaveText('2 с')
    await summary.click()
    await expect(page.locator('.answer-energy')).toContainText('18 Вт')
    expect(app.calls[0].limit).toBe(64)
    await options(page)
    await mode.selectOption('fast')
    app.end()
    await saved(page)
    await expect(summary).toHaveText('2 с')
    await expect(page.locator('.answer-energy dl')).toHaveCount(0)
    expect(app.read(id).turns.at(-1).energy.mode).toBe('eco')
    await page.reload()
    await page.click('.tree .title')
    await expect(page.locator('.answer-energy')).toHaveCount(1)
    await page.locator('.answer-energy button').click()
    await expect(page.locator('.answer-energy')).toContainText('6 ток/с')
    await expect(page.locator('.answer-energy')).toContainText('10 мВт·ч')
    await expect(page.locator('.answer-energy')).toContainText('Экономичный')
    await expect(page.locator('.answer-energy')).toContainText('55 °C')
    await expect(page.locator('.answer-energy dl')).toBeInViewport({ ratio: 1 })
    await page.setViewportSize({ width: 375, height: 760 })
    await options(page)
    await expect(mode).toBeVisible()
    expect(await page.locator('#bar').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(
      1,
    )
  },
)

test('compact telemetry keeps scope, readings and optional explanations legible on small screens', async ({
  page,
  app,
}) => {
  const id = app.seed(3)
  const chat = app.read(id)
  chat.turns[0].energy = {
    mode: 'balanced',
    seconds: 12.4,
    samples: 13,
    source: 'battery',
    wh: 0.05167,
    watts: 15,
    tokens: 124,
    cpuPct: 39.5,
    tempC: 55,
    threads: 4,
    batteryPct: 0.0833,
  }
  chat.turns[1].energy = {
    mode: 'fast',
    seconds: 1.5,
    samples: 2,
    source: 'package',
    wh: 0.01,
    cpuPct: 0,
    threads: 1,
  }
  chat.turns[2].energy = { mode: 'standard', seconds: 62, samples: 0, tokens: 0 }
  app.save(chat)
  await enter(page, app.url)
  await page.click('.tree .title')
  const panels = page.locator('.answer-energy')
  const system = panels.first()
  await system.locator('button').click()
  await expect(system.locator('summary')).toHaveText('Весь компьютер · 13 замеров')
  await expect(system.locator('dl')).toContainText('124 токена')
  await expect(system.locator('dl')).toContainText('0,0833 % заряда')
  await expect(system.locator('.cpu-load')).toContainText('39,5 %')
  await expect(system.locator('p')).toBeHidden()
  for (const width of [1280, 375, 320]) {
    await page.setViewportSize({ width, height: 700 })
    const size = await system.evaluate((el) => ({
      height: el.clientHeight,
      overflow: el.scrollWidth - el.clientWidth,
    }))
    expect(size.overflow).toBeLessThanOrEqual(1)
    expect(size.height).toBeLessThan(190)
  }
  await system.locator('summary').press('Enter')
  await expect(system.locator('p')).toBeVisible()
  await expect(system.locator('p')).toContainText('от полной ёмкости батареи')
  await expect(system.locator('p')).toContainText('время обработки запроса')
  const cpu = panels.nth(1)
  await cpu.locator('button').click()
  await expect(cpu.locator('summary')).toContainText('Только CPU · 2 замера')
  await expect(cpu.locator('.cpu-load')).toContainText('0 %')
  await expect(cpu.locator('dl')).toContainText('1 поток')
  await cpu.locator('summary').click()
  await expect(cpu.locator('p')).toContainText('Intel RAPL')
  await expect(cpu.locator('p')).toContainText('погрешность выше')
  const missing = panels.last()
  await expect(missing.locator('button')).toHaveText('1 мин 2 с')
  await missing.locator('button').click()
  await expect(missing.locator('dl')).toContainText('Нет данных о расходе')
  await expect(missing.locator('dl')).not.toContainText('ток/с')
  await expect(missing.locator('.cpu-load')).toHaveCount(0)
  await missing.locator('summary').click()
  await expect(missing.locator('p')).toContainText('Нет надёжных показаний')
})

test('history exports the selected inactive chat and keeps import available in an empty library', async ({
  page,
  app,
}) => {
  await enter(page, app.url)
  await page.click('#importTree')
  await expect(page.getByLabel('Файл дерева')).toBeVisible()
  await page.keyboard.press('Escape')
  const inactive = app.seed(3, 'Другое дерево')
  app.save({ ...app.read(inactive), treeView: { layout: 'crown', structure: 'original' } })
  app.seed(1, 'Текущая беседа')
  await options(page)
  await page.click('#refresh')
  await page.getByText('Текущая беседа', { exact: true }).click()
  await expect(page.locator('#history #transfer,#history #importTree,#history #openTemporary')).toHaveCount(0)
  await page.locator('.tree').filter({ hasText: 'Другое дерево' }).locator('.menu').click()
  await page.click('#transfer')
  await expect(page.locator('#treeTransfer h3').first()).toHaveText('Другое дерево')
  await page.getByLabel('Включить тезисы, темы и вид дерева').check()
  const file = page.waitForEvent('download')
  await page.getByText('Скачать дерево JSON').click()
  const doc = JSON.parse(readFileSync(await (await file).path(), 'utf8'))
  expect(doc.title).toBe('Другое дерево')
  expect(doc.turns).toHaveLength(3)
  expect(doc.view.layout).toBe('crown')
  await page.keyboard.press('Escape')
  await expect(page.locator('.tree.active')).toContainText('Текущая беседа')
})

test('temporary chat saves only on request, preserves model choices and retries navigation without duplicating', async ({
  page,
  app,
}) => {
  const prior = app.seed(1, 'Начальная беседа')
  await enter(page, app.url)
  await page.click('.tree .title')
  await expect(page.locator('.answer')).toHaveCount(1)
  await page.fill('#input', 'Обычный черновик')
  await page.setViewportSize({ width: 360, height: 740 })
  await page.click('header #openTemporary')
  const input = page.getByLabel('Временное сообщение')
  const model = page.getByLabel('Модель временного чата')
  const keep = page.getByRole('button', { name: 'Сохранить в историю' })
  await expect(keep).toBeDisabled()
  await input.fill('Первый вопрос')
  await input.press('Enter')
  await expect(page.locator('#temporaryChat .answer')).toHaveCount(1)
  await expect(keep).toBeEnabled()
  await model.selectOption('ollama:local')
  await input.fill('Второй вопрос')
  await input.press('Enter')
  await expect(page.locator('#temporaryChat .answer')).toHaveCount(2)
  await expect(keep).toBeEnabled()
  await input.fill('Следующий вопрос')
  expect(app.count()).toBe(1)
  await page.route('**/tree/import', (route) => route.fulfill({ status: 409 }), { times: 1 })
  await keep.click()
  await expect(page.locator('#temporaryChat [role=status]')).not.toBeEmpty()
  await expect(input).toHaveValue('Следующий вопрос')
  expect(app.count()).toBe(1)
  await page.route('**/read', (route) => route.fulfill({ status: 400 }), { times: 1 })
  await keep.click()
  await page.getByRole('button', { name: 'Открыть беседу', exact: true }).click()
  await expect(page.locator('#temporaryChat')).toHaveCount(0)
  await expect(page.locator('#model')).toHaveValue('ollama:local')
  await expect(page.locator('#input')).toHaveValue('Следующий вопрос')
  expect(app.count()).toBe(2)
  expect(app.calls).toHaveLength(2)
  const savedId = new URL(page.url()).searchParams.get('chat')!
  expect(app.read(savedId).turns.map((t: { model: string }) => t.model)).toEqual([
    'ollama:fixture',
    'ollama:local',
  ])
  await page.press('#input', 'Enter')
  await saved(page)
  expect(app.calls[2].messages).toHaveLength(6)
  expect(app.read(savedId).turns).toHaveLength(3)
  await page.click('#showHistory')
  await page.getByText('Начальная беседа', { exact: true }).click()
  await expect(page.locator('#input')).toHaveValue('Обычный черновик')
  expect(app.read(prior).turns).toHaveLength(1)
})

test('temporary chat survives a memory warning when changing models', async ({ page, app }) => {
  app.resident()
  await enter(page, app.url)
  await page.click('#openTemporary')
  const input = page.getByLabel('Временное сообщение')
  await input.fill('Привет')
  await input.press('Enter')
  await expect(page.getByRole('button', { name: 'Сохранить в историю' })).toBeEnabled()
  await page.selectOption('#temporaryChat select', 'ollama:local')
  await input.fill('Уточнение')
  await input.press('Enter')
  await expect(page.locator('#memoryStatus')).toContainText('другая модель')
  await page.click('#releaseAll')
  await page.click('#apply')
  await expect(page.locator('#memoryStatus')).toContainText('выгружена')
  await page.keyboard.press('Escape')
  await expect(input).toHaveValue('Уточнение')
  await input.press('Enter')
  await expect(page.locator('#temporaryChat .answer')).toHaveCount(2)
  await expect(page.locator('#temporaryChat .answer').last()).toContainText('Интерфейс')
  expect(app.calls[1].messages[1].content).toBe('Привет')
  await page.keyboard.press('Escape')
  expect(app.count()).toBe(0)
})

const gguf = { id: 'gguf:file1', load: 'file1', name: 'GGUF · Qwen + LoRA' }
const ready = { id: 'llama:0123456789abcdef01234567:Qwen', file: 'file1', name: 'llama.cpp · Qwen' }
const llamaPreset = { id: 'launcher', load: 'launcher', name: 'llama.cpp · Qwen4-IQ4_XS + LoRA' }
async function modelCatalog(page: Page) {
  await page.route('**/catalog', (route) =>
    route.fulfill({
      json: {
        turnProtocol: 1,
        agentAvailable: true,
        models: [{ id: 'ollama:local', name: 'Gemma' }, gguf, llamaPreset],
        guest: false,
      },
    }),
  )
}

test('local model pickers hide the server preset and keep selectable GGUF files', async ({ page, app }) => {
  await modelCatalog(page)
  const starts: string[] = []
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname
    if (path === '/start' || path === '/load') starts.push(path)
  })
  await page.goto(app.url)
  const labels = ['Gemma', gguf.name + ' · загрузить в память']
  await options(page)
  await expect(page.locator('#model option')).toHaveText(labels)
  await page.keyboard.press('Escape')
  await page.click('#openTemporary')
  await expect(page.locator('#temporaryChat select option')).toHaveText(labels)
  await page.keyboard.press('Escape')
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Модель', { exact: true }).click()
  await expect(box.getByLabel('Модель потока').locator('option')).toHaveText(labels)
  expect(starts).toEqual([])
})

test('settings start the llama.cpp preset explicitly and only expose the verified model', async ({
  page,
  app,
}) => {
  await modelCatalog(page)
  await page.route('**/settings', (route) =>
    route.fulfill({ json: { roots: [], defaults: [], missing: [], models: [] } }),
  )
  let starts = 0
  await page.route('**/start', (route) => {
    starts++
    expect(route.request().postDataJSON()).toEqual({ allowMultiple: false })
    return route.fulfill({ json: { model: { id: ready.id, name: ready.name } } })
  })
  await page.goto(app.url)
  await page.click('#settings')
  await page.getByRole('button', { name: 'Модели', exact: true }).click()
  const profile = page.locator('.model-preset')
  await expect(profile).toContainText(llamaPreset.name)
  await expect(profile.getByRole('button')).toBeEnabled()
  expect(starts).toBe(0)
  await profile.getByRole('button', { name: 'Запустить', exact: true }).click()
  await expect(page.locator('#model')).toHaveValue(ready.id)
  await expect(page.locator('#model option:checked')).toHaveText(ready.name)
  await expect(page.locator('#model option[value="launcher"]')).toHaveCount(0)
  expect(starts).toBe(1)
  expect(app.calls).toHaveLength(0)
})

test('Qwen selection waits for a verified startup and overrides an older chat model', async ({
  page,
  app,
}) => {
  const id = app.seed(1)
  const chat = app.read(id)
  chat.turns[0].model = 'ollama:local'
  app.save(chat)
  await modelCatalog(page)
  let resume!: () => void
  const gate = new Promise<void>((done) => {
    resume = done
  })
  await page.route('**/load', async (route) => {
    expect(route.request().postDataJSON().id).toBe('file1')
    await gate
    await route.fulfill({ json: { model: ready } })
  })
  await page.goto(app.url)
  await options(page)
  await page.selectOption('#model', gguf.id)
  await expect(page.locator('#notice')).toContainText('Загрузка')
  await ask(page, 'Дождаться запуска')
  await expect(page.locator('#input')).toHaveValue('Дождаться запуска')
  await expect(page.locator('#send')).toBeDisabled()
  expect(app.calls).toHaveLength(0)
  resume()
  await expect(page.locator('#model')).toHaveValue(ready.id)
  await page.click('#sessions .tree .title')
  await expect(page.locator('.answer')).toHaveCount(1)
  await expect(page.locator('#model')).toHaveValue(ready.id)
  await page.route('**/catalog', (route) =>
    route.fulfill({
      json: {
        turnProtocol: 1,
        agentAvailable: true,
        models: [{ id: 'ollama:local', name: 'Gemma' }, ready],
        guest: false,
      },
    }),
  )
  await page.reload()
  await expect(page.locator('.answer')).toHaveCount(1)
  await expect(page.locator('#model')).toHaveValue(ready.id)
  const query = page.waitForRequest('**/send')
  await ask(page, 'Кто отвечает?')
  expect((await query).postDataJSON().model).toBe(ready.id)
})
test('Qwen loading resumes only after a confirmed release, with the original draft', async ({
  page,
  app,
}) => {
  await modelCatalog(page)
  app.resident()
  let loads = 0
  await page.route('**/load', (route) =>
    route.fulfill(++loads === 1 ? { status: 412, json: {} } : { json: { model: ready } }),
  )
  await page.goto(app.url)
  await page.fill('#input', 'Оставь черновик')
  await options(page)
  await page.selectOption('#model', gguf.id)
  await expect(page.locator('#memoryStatus')).toContainText('Qwen')
  await page.click('#releaseAll')
  await page.click('#cancel')
  expect(loads).toBe(1)
  await page.click('#releaseAll')
  await page.click('#apply')
  await expect(page.locator('#model')).toHaveValue(ready.id)
  expect(loads).toBe(2)
  await expect(page.locator('#input')).toHaveValue('Оставь черновик')
  expect(app.calls).toHaveLength(0)
})
test('failed or mismatched startup cannot silently send to another model', async ({ page, app }) => {
  await modelCatalog(page)
  let attempt = 0
  await page.route('**/load', (route) =>
    route.fulfill({
      json: ++attempt === 1 ? { error: 'Недостаточно памяти' } : { model: { ...ready, file: 'other' } },
    }),
  )
  await page.goto(app.url)
  for (const error of ['Недостаточно памяти', 'не подтвердил']) {
    await options(page)
    await page.selectOption('#model', gguf.id)
    await expect(page.locator('#notice')).toContainText(error)
    await expect(page.locator('#model')).toHaveValue('')
    await ask(page, 'Не отправлять')
    await expect(page.locator('#input')).toHaveValue('Не отправлять')
    await expect(page.locator('#send')).toBeDisabled()
    expect(app.calls).toHaveLength(0)
  }
  await options(page)
  await page.selectOption('#model', 'ollama:local')
  await expect(page.locator('#send')).toBeEnabled()
})

test('settings select the exact GGUF and the temporary picker keeps its own selection', async ({
  page,
  app,
}) => {
  await modelCatalog(page)
  await page.route('**/settings', (route) =>
    route.fulfill({
      json: {
        roots: ['~/models'],
        defaults: [],
        missing: [],
        models: [{ id: 'file1', name: 'Qwen', path: '~/models/Qwen.gguf' }],
      },
    }),
  )
  await page.route('**/load', (route) => route.fulfill({ json: { model: ready } }))
  await page.goto(app.url)
  await page.click('#settings')
  await page.getByRole('button', { name: 'Модели', exact: true }).click()
  await page.click('#files button')
  await expect(page.locator('#model')).toHaveValue(ready.id)
  await options(page)
  await page.selectOption('#model', 'ollama:local')
  await page.click('#refresh')
  await expect(page.locator('#model option[value="gguf:file1"]')).toHaveCount(1)
  await page.click('#openTemporary')
  await page.selectOption('#temporaryChat select', gguf.id)
  await expect(page.locator('#temporaryChat select')).toHaveValue(ready.id)
  const input = page.getByLabel('Временное сообщение')
  await input.fill('Привет')
  const query = page.waitForRequest('**/temporary')
  await input.press('Enter')
  expect((await query).postDataJSON().model).toBe(ready.id)
  await page.keyboard.press('Escape')
  await expect(page.locator('#model')).toHaveValue('ollama:local')
  expect(app.count()).toBe(0)
})

async function mockClipboard(page: Page) {
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (value: string) => {
          document.body.dataset.copied = value
        },
      },
    }),
  )
}

test('copy an individual code block while streaming and after saving without changing quote offsets', async ({
  page,
  app,
}) => {
  await enter(page, app.url)
  await mockClipboard(page)
  await ask(page, 'Поток')
  await expect(page.locator('.answer [data-at=pending]')).toHaveCount(1)
  const first = 'def hello():\n    print("Привет")  '
  const second = '\t<main>пример</main>\n\n  текст'
  app.chunk('До\n```python\n' + first)
  const buttons = page.locator('.answer .copy-code')
  await expect(buttons.first()).toHaveAccessibleName('Скопировать код')
  await buttons.first().click()
  await expect(page.locator('body')).toHaveAttribute('data-copied', first)
  await expect(buttons.first()).toHaveAttribute('data-copied', 'true')
  app.chunk('\n```\nМежду\n```\n' + second + '\n```\nПосле')
  app.end()
  await saved(page)
  await expect(buttons).toHaveCount(2)
  const content = page.locator('.answer .content')
  const original = await content.textContent()
  expect(original).toBe('До\n' + first.trimEnd() + '\nМежду\n' + second + '\nПосле')
  await buttons.last().click()
  await expect(page.locator('body')).toHaveAttribute('data-copied', second)
  expect(await content.textContent()).toBe(original)
  await buttons.first().click()
  await expect(page.locator('body')).toHaveAttribute('data-copied', first)
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await buttons.last().click()
  const manual = page.getByLabel('Код из блока')
  await expect(manual).toHaveValue(second)
  expect(
    await manual.evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd)),
  ).toBe(second)
  expect(await content.textContent()).toBe(original)
  await page.keyboard.press('Escape')
  await expect(manual).toHaveCount(0)
})

test('agent settings persist the retry budget and switch between repair, one-shot and chat', async ({
  page,
  app,
}) => {
  await enter(page, app.url)
  const strategy = page.getByLabel('Стратегия', { exact: true })
  const repairs = page.getByRole('slider', { name: 'Исправлений после ошибки' })
  const seconds = page.getByLabel('Время проверки запуска')
  const reset = page.getByRole('button', { name: 'Вернуть по умолчанию' })
  async function settings() {
    await page.click('#settings')
    await page.locator('#preferences .agent-tab').click()
  }
  async function send(mode: 'chat' | 'agent' = 'agent') {
    await page.keyboard.press('Escape')
    await chooseMode(page, mode)
    const before = app.calls.length
    const pending = page.waitForResponse(mode === 'agent' ? '**/turn' : '**/send')
    await ask(page, 'Создай сломанный скрипт ~/broken.py')
    await saved(page)
    expect(existsSync(app.dir + '/broken.py')).toBe(false)
    await expect(page.locator('.file-chip')).toHaveCount(0)
    const result = await pending
    return {
      agent: result.request().postDataJSON().selection,
      calls: app.calls.slice(before),
      stream: await result.text(),
    }
  }
  await settings()
  await expect(reset).toBeDisabled()
  await repairs.fill('3')
  await seconds.selectOption('5')
  await page.reload()
  await settings()
  await expect(repairs).toHaveValue('3')
  await expect(seconds).toHaveValue('5')
  const repair = await send()
  expect(repair.agent).toEqual({ mode: 'agent', strategy: 'repair', maxRepairs: 3, checkSeconds: 5 })
  // One routing decision plus the first draft and exactly three corrections.
  expect(repair.calls).toHaveLength(5)
  expect(repair.stream.match(/Исправляю ошибку/g)).toHaveLength(3)
  await settings()
  await strategy.selectOption('once')
  await expect(repairs).toHaveCount(0)
  const once = await send()
  expect(once.agent.strategy).toBe('once')
  expect(once.calls).toHaveLength(2)
  expect(once.stream).not.toContain('Исправляю')
  await settings()
  await expect(strategy.locator('option[value=chat]')).toHaveCount(0)
  const chat = await send('chat')
  expect(chat.agent).toBeUndefined()
  expect(chat.calls).toHaveLength(1)
  await expect(page.locator('.answer .content').last()).toContainText('Интерфейс')
  await settings()
  await reset.click()
  await page.reload()
  await settings()
  await expect(strategy).toHaveValue('repair')
  await expect(repairs).toHaveValue('1')
  await expect(seconds).toHaveValue('2')
  await expect(reset).toBeDisabled()
})

test('reuse a failed request safely or clarify it to continue without a code dump', async ({ page, app }) => {
  await enter(page, app.url)
  await chooseMode(page)
  const question = 'Создай сломанный скрипт ~/failed.py без запуска'
  await ask(page, question)
  await saved(page)
  const retry = page.getByRole('button', { name: 'Вернуть запрос в поле ввода' })
  await expect(retry).toBeVisible()
  const before = app.calls.length
  await page.fill('#input', 'черновик')
  await retry.click()
  await expect(page.locator('#input')).toHaveValue('черновик')
  await page.fill('#input', '')
  await retry.click()
  await expect(page.locator('#input')).toHaveValue(question)
  expect(app.calls.length).toBe(before)
  expect(existsSync(app.dir + '/failed.py')).toBe(false)
  await page.reload()
  await expect(retry).toBeVisible()
  await chooseMode(page)
  await ask(page, 'Попробуй ещё раз')
  await saved(page)
  await expect(page.locator('.file-command code')).toHaveText(
    "python3 '" + realpathSync(app.dir) + "/failed.py'",
  )
  await expect(page.locator('.answer pre')).toHaveCount(0)
  expect(readFileSync(app.dir + '/failed.py', 'utf8')).toBe('print(1)\n')
})

test('copy the terminal command after creating and editing a file without sending it to the model', async ({
  page,
  app,
}) => {
  await enter(page, app.url)
  await mockClipboard(page)
  await chooseMode(page)
  await ask(page, 'Создай скрипт ~/snake-hi.py без запуска')
  await saved(page)
  const command = "python3 '" + realpathSync(app.dir + '/snake-hi.py') + "'"
  const launch = page.locator('.file-command')
  const copy = launch.getByRole('button', { name: 'Скопировать команду запуска' })
  await expect(launch).toContainText('Запуск в терминале')
  await expect(launch.locator('code')).toHaveText(command)
  await page.reload()
  await expect(launch.locator('code')).toHaveText(command)
  await mockClipboard(page)
  const calls = app.calls.length
  const edit = 'Исправь код без запуска'
  await page.fill('#input', edit)
  await copy.click()
  await expect(copy).toHaveText('Скопировано')
  await expect(page.locator('body')).toHaveAttribute('data-copied', command)
  await expect(page.locator('#input')).toHaveValue(edit)
  expect(app.calls).toHaveLength(calls)

  await chooseMode(page)
  const next = page.waitForRequest('**/turn')
  await page.press('#input', 'Enter')
  await saved(page)
  expect((await next).postDataJSON().selection.target).toEqual({
    name: '~/snake-hi.py',
    version: expect.any(String),
  })
  expect(JSON.stringify(app.calls)).not.toContain(command)
  const id = new URL(page.url()).searchParams.get('chat')!
  expect(JSON.stringify(app.read(id))).not.toContain(command)
  await expect(launch.locator('code')).toHaveText(command)

  await page.setViewportSize({ width: 360, height: 720 })
  await expect(copy).toBeInViewport({ ratio: 1 })
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await copy.click()
  const manual = page.getByRole('textbox', { name: 'Команда запуска' })
  await expect(manual).toBeFocused()
  expect(
    await manual.evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd)),
  ).toBe(command)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Отключить файл' }).click()
  await expect(launch).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.answer .content').last()).toContainText('Обновил')
  await expect(launch).toHaveCount(0)
})

test('a direct home action saves and edits without streaming source or asking for approval', async ({
  page,
  app,
}) => {
  const name = '~/game-of-life.py'
  const path = app.dir + '/game-of-life.py'
  const prompt = 'а ты можешь создать файлик и туда положить игру в ~/game-of-life.py ?'
  await enter(page, app.url)
  await chooseMode(page)
  const response = page.waitForResponse('**/turn')
  await ask(page, prompt)
  await saved(page)
  const stream = await (await response).text()
  expect(stream).toContain('Проверяю запуск')
  expect(stream).not.toContain('print(1)')
  const steps = page.locator('.answer details.thinking')
  await expect(steps.locator('summary')).toContainText('Ход работы')
  await steps.locator('summary').click()
  await expect(steps).toContainText(/Готовлю файл.*Проверяю запуск.*Сохраняю/s)
  await expect(steps).toContainText('Соберу поле из ячеек')
  expect(JSON.stringify(app.calls[1].messages)).not.toContain('Соберу поле из ячеек')
  await expect(steps).toContainText(/\d+ симв/)
  await expect(steps).not.toContainText('print(1)')
  await steps.locator('summary').click()
  expect(app.calls[0].request).toBe(prompt)
  expect(JSON.parse(app.calls[1].request)).toMatchObject({ request: prompt, file: name })
  const chip = page.locator('.file-chip button').first()
  await expect(chip).toContainText('Открыть файл')
  await expect(chip).toContainText(name)
  await expect(page.locator('.answer .content')).toContainText('Создал')
  await expect(page.locator('.answer pre, .write-code, #workFile')).toHaveCount(0)
  const id = new URL(page.url()).searchParams.get('chat')!
  expect(app.read(id).turns[0].answer).not.toContain('print(1)')
  expect(JSON.stringify(app.read(id))).not.toContain('Соберу поле из ячеек')
  expect(readFileSync(path, 'utf8')).toBe('print(1)\n')
  await chip.click()
  await expect(page.locator('#workFile pre')).toHaveText('print(1)')
  await page.keyboard.press('Escape')
  await ask(page, 'Исправь код без запуска')
  await saved(page)
  expectInitialProgram(app.calls.at(-1)!.request)
  await expect(page.locator('.answer .content').last()).toContainText('Обновил')
  expect(readFileSync(path, 'utf8')).toBe('print(2)\n')
  await chip.click()
  await expect(page.locator('#workFile pre')).toHaveText('print(2)')
  await page.click('#workFile .primary')
  writeFileSync(path, 'print(3)')
  await ask(page, 'Исправь ошибку')
  await saved(page)
  await expect(page.locator('.answer .content').last()).toContainText('изменился')
  expect(JSON.stringify(app.calls)).not.toContain('print(3)')
  expect(readFileSync(path, 'utf8')).toBe('print(3)')
})

test('an older answer uses the original question for a filename and cannot replace an unrelated home file', async ({
  page,
  app,
}) => {
  const id = app.seed(1)
  const chat = app.read(id)
  chat.turns[0].question = 'Создай файл ~/demo.py'
  chat.turns[0].answer = 'Скопируйте в ~/other.py\n```python\nprint(123)\n```'
  app.save(chat)
  writeFileSync(app.dir + '/demo.py', 'original')
  await enter(page, app.url)
  await page.click('.tree .title')
  await page.click('.write-code')
  await expect(page.getByLabel('Имя нового файла')).toHaveValue('~/demo.py')
  await page.click('#workFile .primary')
  await expect(page.locator('#workFile [role=alert]')).toContainText('уже есть')
  expect(readFileSync(app.dir + '/demo.py', 'utf8')).toBe('original')
  expect(existsSync(app.dir + '/other.py')).toBe(false)
  await page.getByLabel('Имя нового файла').fill('~/fresh.py')
  await page.click('#workFile .primary')
  await expect(page.locator('#workFile h2')).toHaveText('Файл сохранён')
  expect(readFileSync(app.dir + '/fresh.py', 'utf8').trim()).toBe('print(123)')
  expect(app.calls).toHaveLength(0)
})

test('local file mode proposes, rereads external edits and writes only approved versions', async ({
  page,
  app,
}) => {
  await enter(page, app.url)
  await page.click('.file-open')
  await expect(page.locator('#workFile h2')).toHaveText('Создать файл с моделью')
  await expect(page.locator('.file-example')).toContainText('таймером')
  await page.locator('.file-info summary').click()
  await expect(page.locator('.file-info')).toContainText('не запускает код')
  await page.getByLabel('Имя нового файла').fill('answer.js')
  await page.click('#workFile .primary')
  await expect(page.locator('.file-chip')).toContainText('answer.js')
  const manual = page.waitForRequest('**/send')
  await ask(page, 'Напиши код')
  await expect(page.locator('.file-chip')).toContainText('Проверить изменения')
  expect((await manual).postDataJSON()).not.toHaveProperty('agent')
  expect(JSON.parse(app.calls[0].request)).toEqual({ file: 'answer.js', source: null, request: 'Напиши код' })
  const id = new URL(page.url()).searchParams.get('chat')!
  const path =
    app.dir + '/Library/Application Support/QwenRunner/conversations/files/' + id + '/root/answer.js'
  expect(existsSync(path)).toBe(false)
  await page.click('.file-chip button:first-child')
  await expect(page.locator('#workFile pre')).toHaveText('const a = 1')
  await page.getByRole('button', { name: 'Создать файл', exact: true }).click()
  await expect(page.locator('#workFile h2')).toHaveText('Файл сохранён')
  expect(readFileSync(path, 'utf8')).toBe('const a = 1\n')
  await page.click('#workFile .primary')
  writeFileSync(path, 'const a = 2\n')
  await ask(page, 'Ошибка, исправь')
  await expect(page.locator('.file-chip')).toContainText('Проверить изменения')
  expect(JSON.parse(app.calls[1].request).source).toBe('const a = 2\n')
  expect(app.read(id).turns[1].question).toBe('Ошибка, исправь')
  await page.click('.file-chip button:first-child')
  await page.getByRole('button', { name: 'Было', exact: true }).click()
  await expect(page.locator('#workFile pre')).toHaveText('const a = 2')
  await page.getByRole('button', { name: 'Предложение', exact: true }).click()
  await expect(page.locator('#workFile pre')).toHaveText('const a = 3')
  await page.click('#workFile .primary')
  await expect(page.locator('#workFile h2')).toHaveText('Файл сохранён')
  expect(readFileSync(path, 'utf8')).toBe('const a = 3\n')
  await page.reload()
  await page.click('.file-open')
  await page.getByLabel('Файлы ветки').selectOption('answer.js')
  await expect(page.locator('#workFile pre')).toHaveText('const a = 3')
  await page.click('#workFile .primary')
  await page.getByRole('button', { name: 'Отключить файл' }).click()
  await ask(page, 'Обычный вопрос')
  await expect.poll(() => app.calls.at(-1)?.request).toBe('Обычный вопрос')
})

test('a saved code block becomes a file, a later editor change blocks overwriting it', async ({
  page,
  app,
}) => {
  const id = app.seed(1)
  const chat = app.read(id)
  chat.turns[0].answer = 'Пример\n```js\nconst one = 1\n```'
  app.save(chat)
  await enter(page, app.url)
  await page.click('.tree .title')
  await page.click('.write-code')
  await expect(page.getByLabel('Имя нового файла')).toHaveValue('main.js')
  await page.click('#workFile .primary')
  await expect(page.locator('#workFile h2')).toHaveText('Файл сохранён')
  await page.click('#workFile .primary')
  const path = app.dir + '/Library/Application Support/QwenRunner/conversations/files/' + id + '/root/main.js'
  await ask(page, 'Исправь')
  await expect(page.locator('.file-chip')).toContainText('Проверить изменения')
  await page.click('.file-chip button:first-child')
  writeFileSync(path, 'const one = 5')
  await page.click('#workFile .primary')
  await expect(page.locator('#workFile [role=alert]')).toContainText('изменился')
  expect(readFileSync(path, 'utf8')).toBe('const one = 5')
})

test('a highlighted thought and a comment on the same quote keep separate markers', async ({ page, app }) => {
  await enter(page, app.url)
  await ask(page, 'Modbus')
  await saved(page)
  await expect(page.locator('article.user .meta small')).toContainText('ВОПРОС')
  await expect(page.locator('article.answer .meta small')).toContainText('ОТВЕТ')
  const phrase = page.locator('.answer strong').last()
  for (const [color, key] of [
    ['Мятный', 'mint'],
    ['Розовый', 'rose'],
  ]) {
    await phrase.scrollIntoViewIfNeeded()
    await select(page, '.answer strong')
    await page.getByRole('button', { name: 'Выбрать цвет мысли' }).click()
    await page.getByRole('button', { name: color, exact: true }).click()
    await expect.poll(() => page.evaluate((name) => CSS.highlights.get(name)?.size, key)).toBe(1)
    await expect(page.locator('#count')).toHaveText('1')
  }
  await select(page, '.answer strong')
  await page.click('#annotate')
  await page.fill('#value', 'Уточнить у коллеги')
  await page.click('#apply')
  await expect(page.locator('.note[data-marker=note]')).toContainText('Уточнить у коллеги')
  await page.reload()
  await expect(page.locator('#count')).toHaveText('2')
  await page.click('#openMap')
  await page.getByRole('button', { name: 'Дерево 3D' }).click()
  const note = page.locator('.tree-idea[data-marker=note] rect.idea-dot')
  const thought = page.locator('.tree-idea[data-marker=rose] circle.idea-dot')
  await expect(note).toBeVisible()
  await expect(thought).toBeVisible()
  expect(await note.evaluate((el) => getComputedStyle(el).fill)).not.toBe(
    await thought.evaluate((el) => getComputedStyle(el).fill),
  )
  await expect(page.locator('.idea-row[data-marker=note] span')).toHaveText('Заметка')
  await expect(page.locator('.idea-row[data-marker=rose] span')).toHaveText('Мысль')
})

test('rainbow thoughts keep readable multiline quotes, toggle their line and delete separately from comments', async ({
  page,
  app,
}) => {
  const id = app.seed(1)
  const chat = app.read(id)
  chat.notes = []
  chat.turns[0].answer =
    '**Первый подход:** Смысл задан извне. Здесь смысл — это **служение и сопричастность высшему порядку**.'
  app.save(chat)
  await enter(page, app.url)
  await page.click('.tree .title')
  const answer = page.locator('.answer .content')
  const original = await answer.textContent()
  await answer.evaluate((el) => {
    const range = new Range()
    range.selectNodeContents(el)
    getSelection()!.removeAllRanges()
    getSelection()!.addRange(range)
  })
  await page.click('.pick-marker')
  const palette = page.locator('#selection')
  await expect(palette.locator('[data-marker]')).toHaveCount(9)
  const first = answer.locator('strong').first()
  for (const color of ['Красный', 'Оранжевый', 'Жёлтый', 'Зелёный', 'Голубой', 'Синий', 'Фиолетовый']) {
    const button = palette.getByRole('button', { name: color, exact: true })
    const key = await button.getAttribute('data-marker')
    await button.click()
    await expect(palette).toHaveCount(0)
    await expect.poll(() => app.read(id).notes[0]?.marker).toBe(key)
    await first.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
  }
  await expect(page.locator('#count')).toHaveText('1')
  expect(await answer.textContent()).toBe(original)
  const [thought] = app.read(id).notes
  expect(thought.quote).toBe(original)
  await palette.getByText('Убрать линию').click()
  await expect.poll(() => page.evaluate(() => CSS.highlights.get('violet-fill')?.size)).toBe(1)
  const updated = app.read(id)
  updated.notes.push({ ...thought, id: 'comment', marker: 'note', text: 'Независимый комментарий' })
  app.save(updated)
  await page.reload()
  await expect(page.locator('#count')).toHaveText('2')
  await expect.poll(() => page.evaluate(() => CSS.highlights.get('violet-fill')?.size)).toBe(1)
  expect(await page.evaluate(() => CSS.highlights.has('notes'))).toBe(false)
  await first.click()
  await palette.getByText('Подчеркнуть').click()
  await expect.poll(() => page.evaluate(() => CSS.highlights.get('violet')?.size)).toBe(1)
  await first.click()
  await palette.getByText('Удалить мысль').click()
  await expect(page.locator('#apply')).toHaveText('Удалить мысль')
  await page.keyboard.press('Escape')
  await expect(page.locator('#count')).toHaveText('2')
  await first.click()
  await palette.getByText('Удалить мысль').click()
  await page.click('#apply')
  await expect(page.locator('#count')).toHaveText('1')
  expect(app.read(id).notes[0].text).toBe('Независимый комментарий')
  expect(await answer.textContent()).toBe(original)
  await expect.poll(() => page.evaluate(() => CSS.highlights.get('notes')?.size)).toBe(1)
})

test('on a narrow screen a tap edits only the marked occurrence', async ({ page, app }) => {
  const id = app.seed(1)
  const chat = app.read(id)
  chat.notes = []
  chat.turns[0].answer = '**Повтор** и **Повтор**'
  app.save(chat)
  await enter(page, app.url)
  await page.click('.tree .title')
  await page.setViewportSize({ width: 320, height: 660 })
  await select(page, '.answer strong')
  await page.click('.pick-marker')
  await expect(page.locator('#selection')).toBeInViewport({ ratio: 1 })
  await page.getByLabel('Жёлтый', { exact: true }).click()
  await expect(page.locator('#count')).toHaveText('1')
  const words = page.locator('.answer strong')
  await words.first().click()
  await expect(page.locator('#selection')).toHaveCount(0)
  await words.last().click()
  await expect(page.locator('#selection')).toBeInViewport({ ratio: 1 })
  await expect(page.locator('#selection [aria-pressed=true]')).toHaveAttribute('aria-label', 'Жёлтый')
  await page.keyboard.press('Escape')
  await expect(page.locator('#selection')).toHaveCount(0)
})

test('streaming on a phone keeps the last color on a single leaf', async ({ page, app }) => {
  await page.setViewportSize({ width: 360, height: 760 })
  await enter(page, app.url)
  await ask(page, 'Поток')
  await expect.poll(() => app.calls.length).toBe(1)
  app.chunk('**Цитата** в начале ответа.\n\n')
  await expect(page.locator('.answer strong')).toHaveText('Цитата')
  await expect(page.locator('.answer .meta small')).toContainText('ОТВЕТ')
  for (const color of ['Розовый', 'Мятный']) {
    await select(page, '.answer strong')
    await expect(page.locator('#selection')).toBeInViewport({ ratio: 1 })
    await page.click('.pick-marker')
    await page.getByRole('button', { name: color, exact: true }).click()
  }
  app.end()
  await saved(page)
  await expect.poll(() => page.evaluate(() => CSS.highlights.get('mint')?.size)).toBe(1)
  const chat = new URL(page.url()).searchParams.get('chat')!
  expect(app.read(chat).notes.map((n: { marker: string }) => n.marker)).toEqual(['mint'])
})

test('history time shares the title hit area without stealing project or menu clicks', async ({
  page,
  app,
}) => {
  const name = 'Механика получения инсайта'
  const id = app.seed(1, name)
  const other = app.seed(1, 'Другой чат')
  const project = randomUUID()
  app.projects([{ id: project, name: 'Лаборатория' }])
  await enter(page, app.url)
  const row = page.locator('#sessions .tree').filter({ hasText: name })
  const button = row.getByRole('button', { name, exact: true })
  const time = row.locator('time')
  const background = () => button.evaluate((el) => getComputedStyle(el).backgroundColor)
  await row.locator('.title').hover()
  const hover = await background()
  await expect(button).toBeVisible()
  await time.hover()
  expect(await button.evaluate((el) => el.matches(':hover'))).toBe(true)
  expect(await background()).toBe(hover)
  await time.click()
  await expect(button).toHaveAttribute('aria-current', 'true')
  await expect(page).toHaveURL(new RegExp('chat=' + id))
  await page.locator('#sessions .tree').filter({ hasText: 'Другой чат' }).locator('time').click()
  await expect(page).toHaveURL(new RegExp('chat=' + other))
  await time.dragTo(page.locator('.folder-name'))
  await expect(row.locator('.chat-project')).toHaveText('Лаборатория')
  await row.locator('.menu').click()
  await expect(page.locator('#action')).toBeVisible()
  await page.keyboard.press('Escape')
  await row.locator('.chat-project').click()
  await expect(page.locator('#sessions .tree')).toHaveCount(1)
  await expect(page).toHaveURL(new RegExp('chat=' + other))
  await time.click()
  await expect(button).toHaveAttribute('aria-current', 'true')
  await expect(page).toHaveURL(new RegExp('chat=' + id))
})

test('one chronological history keeps labeled chats visible on their start day', async ({ page, app }) => {
  const project = randomUUID()
  app.projects([{ id: project, name: 'Лаборатория' }])
  const seed = (label: string, date: Date, assigned = false, estimatedDate = false) => {
    const id = app.seed(1, label)
    app.save({
      ...app.read(id),
      createdAt: date.getTime(),
      project: assigned ? project : undefined,
      estimatedDate,
    })
    return id
  }
  const latest = seed('Питание', new Date(2026, 0, 12, 12, 7), true)
  seed('Контроллер', new Date(2026, 0, 12, 0, 1))
  const older = seed('Датчик', new Date(2026, 0, 11, 23, 59), false, true)
  await enter(page, app.url)
  const titles = page.locator('#sessions .title')
  const days = page.locator('.history-day')
  const all = ['Питание', 'Контроллер', 'Датчик']
  await expect(titles).toHaveText(all)
  await expect(days).toHaveText(['12-01-2026', '11-01-2026'])
  await expect(page.locator('.chat-info time')).toHaveText(['12:07', '00:01', '≈ 23:59'])
  await expect(page.locator('.chat-info time').first()).toHaveAttribute('title', /12-01-2026 12:07/)
  await titles.last().dragTo(page.locator('.folder-name'))
  await expect(page.locator('.chat-project')).toHaveCount(2)
  await expect(titles).toHaveText(all)
  expect(app.read(older).project).toBe(project)
  await page.locator('.chat-project').first().click()
  await expect(titles).toHaveText(['Питание', 'Датчик'])
  await page.click('.unassigned')
  await expect(titles).toHaveText(['Контроллер'])
  await expect(days).toHaveText(['12-01-2026'])
  await page.locator('.history-scope button').first().click()
  await expect(titles).toHaveText(all)
  await page.locator('.tree .menu').last().click()
  await page.fill('#value', 'Новый заголовок')
  await page.click('#apply')
  await expect(titles).toHaveText(['Питание', 'Контроллер', 'Новый заголовок'])
  await page.reload()
  await expect(titles).toHaveText(['Питание', 'Контроллер', 'Новый заголовок'])
  await expect(page.locator('.chat-project')).toHaveCount(2)
  await page.fill('#search', 'лаборатория')
  await expect(titles).toHaveText(['Питание', 'Новый заголовок'])
  expect(app.read(latest).createdAt).toBe(new Date(2026, 0, 12, 12, 7).getTime())
  expect(app.calls).toHaveLength(0)
})

test('the composer keeps one model picker and hides fine adjustments until requested', async ({
  page,
  app,
}) => {
  await enter(page, app.url)
  await page.fill('#input', 'Черновик')
  const control = page.locator('.options-toggle')
  await expect(control).toContainText('fixture')
  await expect(control).toContainText('Авто')
  await expect(page.locator('.reply-length')).toBeHidden()
  await options(page)
  await page.selectOption('#model', 'ollama:local')
  await page.getByRole('slider', { name: 'Длина ответа' }).press('End')
  await page.getByLabel('Лимит токенов').fill('1520')
  await page.keyboard.press('Escape')
  await expect(control).toBeFocused()
  await expect(control).toContainText('Подробно')
  await expect(control).toContainText('1520')
  await options(page)
  await page.click('#input')
  await expect(page.locator('#generationOptions')).toBeHidden()
  await expect(page.locator('#input')).toHaveValue('Черновик')
  expect(app.calls).toHaveLength(0)
})

test('dictation appends to an existing draft without sending or reading a real microphone', async ({
  page,
  app,
}) => {
  await page.route('**/voice/status', (route) => route.fulfill({ json: { available: true } }))
  await page.route('**/voice', (route) => route.fulfill({ json: { text: 'программу на Python' } }))
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => {
        const context = new AudioContext()
        const wave = context.createOscillator()
        const out = context.createMediaStreamDestination()
        wave.connect(out)
        wave.start()
        return out.stream
      },
    })
  })
  await enter(page, app.url)
  await page.fill('#input', 'Напиши')
  await page.click('.voice-mic')
  await expect(page.locator('.voice-time')).toContainText('0:01')
  await page.getByRole('button', { name: 'В черновик' }).click()
  await expect(page.locator('#input')).toHaveValue('Напиши программу на Python')
  await chooseMode(page)
  await page.fill('#input', 'Напиши')
  await page.click('.voice-mic')
  await expect(page.locator('.voice-time')).toContainText('0:01')
  await expect(
    page.locator('.voice-active').getByRole('button', { name: 'Отправить', exact: true }),
  ).toHaveCount(0)
  await page.getByRole('button', { name: 'В черновик' }).click()
  await expect(page.locator('#input')).toHaveValue('Напиши программу на Python')
  expect(app.calls).toHaveLength(0)
})

test('asking for a program saves it in the current branch and lets the owner test it again', async ({
  page,
  app,
}) => {
  await enter(page, app.url)
  await chooseMode(page)
  await ask(page, 'Напиши программу на Python')
  await saved(page)
  const chip = page.locator('.file-chip button').first()
  await expect(chip).toContainText('Открыть файл')
  await expect(chip).toContainText('main.py')
  const id = new URL(page.url()).searchParams.get('chat')!
  const path = app.dir + '/Library/Application Support/QwenRunner/conversations/files/' + id + '/root/main.py'
  expect(readFileSync(path, 'utf8')).toBe('print(1)\n')
  const command = page.locator('.file-command code')
  await expect(command).toHaveText("python3 '" + realpathSync(path) + "'")
  await page.setViewportSize({ width: 360, height: 720 })
  await expect(command).toBeInViewport({ ratio: 1 })
  expect(await command.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  const calls = app.calls.length
  await ask(page, 'Запусти его')
  await saved(page)
  expect(app.calls).toHaveLength(calls + 1)
  await expect(page.locator('.answer .content').last()).toContainText(
    /Проверка запуска пройдена|запуск недоступен/,
  )
  expect(readFileSync(path, 'utf8')).toBe('print(1)\n')
  await chooseMode(page, 'chat')
  await ask(page, 'Обычный вопрос')
  await saved(page)
  expect(app.calls.at(-1)?.request).toBe('Обычный вопрос')
  expect(JSON.stringify(app.calls.at(-1)?.messages)).not.toContain('print(1)')
  await expect(chip).toContainText('main.py')
})

test('3D leaves render the thesis and its Markdown citation on hover and preserve the original source', async ({
  page,
  app,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const id = app.seed(1)
  const chat = app.read(id)
  const quote = String.raw`в центре романа стоит конфликт между **чистым познанием (созерцанием)** и \*\*жизненной практикой (действием)\*\*.`
  const visible =
    'в центре романа стоит конфликт между чистым познанием (созерцанием) и жизненной практикой (действием).'
  const text = '**Конфликт** идей'
  chat.notes = []
  chat.turns[0].answer = quote
  chat.turns[0].ideas = [{ quote, start: 0, text }]
  app.save(chat)
  await enter(page, app.url)
  await page.click('.tree .title')
  await page.click('#openMap')
  await page.getByRole('button', { name: 'Дерево 3D' }).click()
  const leaf = page.locator('.tree-idea')
  await expect(leaf.locator('text')).toHaveText('Конфликт идей')
  await leaf.locator('.idea-target').hover()
  await expect(page.locator('.tree-preview strong')).toHaveText('Конфликт')
  const row = page.locator('.idea-row')
  await expect(row).toHaveText('Тезис модели Конфликт идей')
  await expect(row.locator('strong')).toHaveText('Конфликт')
  const excerpt = page.locator('.idea-quote')
  await expect(excerpt).toHaveText(visible)
  await expect(excerpt.locator('strong')).toHaveText([
    'чистым познанием (созерцанием)',
    'жизненной практикой (действием)',
  ])
  await leaf.locator('.idea-target').click()
  await page.mouse.move(0, 0)
  await expect(excerpt).toHaveText(visible)
  await page.getByRole('button', { name: /К источнику/ }).click()
  await expect
    .poll(() => page.evaluate(() => CSS.highlights.get('focus')?.values().next().value?.toString()))
    .toBe(visible)
  expect(app.read(id).turns[0].ideas).toEqual([{ quote, start: 0, text }])
})

test('a starred selection and a starred note survive reload, navigate to both quotes and filter the garden', async ({
  page,
  app,
}) => {
  app.seed(1, 'Другой чат')
  const id = app.seed(1, 'Открытие')
  const chat = app.read(id)
  chat.notes = []
  chat.turns[0].answer = 'Важен **перепад напряжения**, а общая **помеха исчезает**.'
  app.save(chat)
  await enter(page, app.url)
  await page.getByRole('button', { name: 'Открытие', exact: true }).click()
  const words = page.locator('.answer .content strong')
  await select(page, '.answer .content strong')
  await page.click('.pick-marker')
  await page.locator('#selection .marker-swatches > button:last-child').click()
  await expect(page.locator('#map button[data-insight]')).toHaveAttribute('data-insight', '1')
  await expect(page.locator('.answer .insight-star')).toHaveCount(1)
  await expect(page.locator('#sessions .insight-star')).toHaveCount(1)
  expect(app.read(id).notes[0]).toMatchObject({ insight: true, text: 'помеха исчезает', marker: 'yellow' })
  await words.last().click()
  await page.getByLabel('Фиолетовый', { exact: true }).click()
  await expect.poll(() => app.read(id).notes[0]?.marker).toBe('violet')
  await words.last().click()
  await expect(page.locator('#selection .insight-toggle')).toHaveAttribute('aria-pressed', 'true')
  await page.click('#selection .insight-toggle')
  await expect(page.locator('#map .insight-point')).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => CSS.highlights.get('violet')?.size)).toBe(1)
  await words.last().click()
  await page.click('#selection .insight-toggle')
  await expect(page.locator('#map .insight-point')).toHaveCount(1)
  await select(page, '.answer .content strong:first-of-type')
  await page.click('#annotate')
  await page.fill('#value', 'Теперь ясно, почему это работает')
  await page.click('#action .insight-toggle')
  await page.click('#apply')
  await expect(page.locator('#threads .note[data-insight]')).toHaveCount(2)
  await expect(page.locator('#threads time')).toHaveCount(2)
  await page.reload()
  const step = page.locator('#map button[data-insight]')
  await expect(step).toHaveAttribute('data-insight', '2')
  await step.hover()
  await expect(page.locator('#preview strong')).toContainText('перепад напряжения')
  for (const quote of ['перепад напряжения', 'помеха исчезает']) {
    await step.click()
    await expect
      .poll(() => page.evaluate(() => CSS.highlights.get('focus')?.values().next().value?.toString()))
      .toBe(quote)
  }
  await page.getByLabel('Категории в истории').selectOption('insights')
  await expect(page.locator('#sessions .chat-open')).toHaveCount(1)
  await page.click('#openGarden')
  await page.getByLabel('Категории в саду').selectOption('insights')
  await expect(page.locator('.garden-tree')).toHaveCount(1)
  await expect(page.locator('.garden-tree .insight-dot')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await page.click('#notes')
  const note = page.locator('#threads .note[data-marker=note]')
  await note.locator('.insight-toggle').click()
  await expect(step).toHaveAttribute('data-insight', '1')
  await expect(note.locator('.body')).toHaveText('Теперь ясно, почему это работает')
  await note.locator('.note-delete').click()
  await page.click('#cancel')
  await expect(note).toHaveCount(1)
  await note.locator('.note-delete').click()
  await page.click('#apply')
  await expect(note).toHaveCount(0)
  await page.click('#threads .note-delete')
  await page.click('#apply')
  await expect(page.locator('#count')).toHaveText('0')
  await expect(step).toHaveCount(0)
  await expect(page.locator('#sessions .chat-open')).toHaveCount(2)
  await expect(page.locator('#sessions .insight-star')).toHaveCount(0)
  expect(app.read(id).turns).toEqual(chat.turns)
})

test('a moment selected while streaming keeps its star through recoloring and completion', async ({
  page,
  app,
}) => {
  await page.setViewportSize({ width: 320, height: 670 })
  await enter(page, app.url)
  await ask(page, 'Поток')
  await expect.poll(() => app.calls.length).toBe(1)
  app.chunk('**Интересная идея** в тексте.\n\n')
  await expect(page.locator('.answer strong')).toBeVisible()
  for (const button of ['.insight-toggle', '[data-marker=mint]']) {
    await select(page, '.answer strong')
    await page.click('.pick-marker')
    await expect(page.locator('#selection .insight-toggle')).toBeInViewport({ ratio: 1 })
    await page.locator('#selection ' + button).click()
  }
  app.end()
  await saved(page)
  await expect(page.locator('#map .insight-point')).toHaveCount(1)
  const chat = app.read(new URL(page.url()).searchParams.get('chat')!)
  expect(chat.notes).toHaveLength(1)
  expect(chat.notes[0]).toMatchObject({
    insight: true,
    marker: 'mint',
    quote: 'Интересная идея',
    at: chat.turns[0].id,
  })
})

test('agent hands off only complete lines and shows per-call context separately from output', async ({
  page,
  app,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enter(page, app.url)
  await chooseMode(page)
  await ask(page, 'а таймер по частям можешь сделать в ~/demo.py без запуска?')
  await saved(page)
  const details = page.locator('.answer details.thinking')
  await expect(details.locator('summary')).toContainText(/Контекст ≈?\d+%/)
  await details.locator('summary').click()
  await expect(details).toContainText('Продолжаю файл · часть 2')
  await expect(details.locator('.task-details')).toContainText('Вызовы 3 / 12')
  await expect(details.locator('.task-details')).toContainText('Части 2')
  await expect(details.locator('.context-details')).toContainText(/Вход 1\s024 · Вывод 12 \/ 4\s096/)
  await expect(details).not.toContainText('print(seconds)')
  expect(readFileSync(app.dir + '/demo.py', 'utf8')).toBe('seconds = 60\nprint(seconds)\n')
  expect(JSON.parse(app.calls[2].request).checkpoint.tail).toBe('seconds = 60\n')
  expect(await details.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
})

test('the same request is text in Chat and an explicit file operation in Agent, with one map node per turn', async ({
  page,
  app,
}) => {
  await enter(page, app.url)
  const picker = page.locator('.turn-picker')
  const field = page.locator('#input')
  await expect(picker).toHaveAttribute('data-mode', 'chat')
  const prompt = 'Создай скрипт ~/task.py без запуска'
  const path = app.dir + '/task.py'
  await ask(page, prompt)
  await saved(page)
  expect(app.calls).toHaveLength(1)
  expect(existsSync(path)).toBe(false)
  const transfer = page.getByRole('button', { name: 'Перенести в Агент' })
  await field.fill('Не потерять вопрос')
  await transfer.click()
  await expect(field).toHaveValue('Не потерять вопрос')
  await expect(picker).toHaveAttribute('data-mode', 'chat')
  await field.fill('')
  await transfer.click()
  await expect(picker).toHaveAttribute('data-mode', 'agent')
  await expect(field).toHaveValue(prompt)
  await expect(page.locator('.turn-scope')).toContainText('~/task.py')
  expect(app.calls).toHaveLength(1)
  await field.press('Enter')
  await saved(page)
  expect(readFileSync(path, 'utf8')).toBe('print(1)\n')
  const id = new URL(page.url()).searchParams.get('chat')!
  expect(app.read(id).turns.map((t: { execution: unknown }) => t.execution)).toEqual([
    { mode: 'chat', outcome: 'completed' },
    { mode: 'agent', operation: 'create', outcome: 'completed', check: 'skipped' },
  ])
  await page.reload()
  await expect(picker).toHaveAttribute('data-mode', 'chat')
  await expect(page.locator('.answer .execution-badge[data-mode=agent]')).toContainText('Файл создан')
  const next = page.waitForRequest('**/send')
  await ask(page, 'Исправь код без запуска')
  await saved(page)
  expect((await next).postDataJSON().selection).toBeUndefined()
  expect(JSON.stringify(app.calls.at(-1)?.messages)).not.toContain('print(1)')
  expect(readFileSync(path, 'utf8')).toBe('print(1)\n')
  await page.click('#openMap')
  await expect(page.locator('.map-step')).toHaveCount(3)
  const action = page.locator('.map-step[data-action]')
  await expect(action.locator('svg.action-glyph')).toHaveCount(1)
  await action.click()
  await expect(page.locator('.map-reader .execution-badge')).toContainText('Агент')
  await page.getByRole('button', { name: 'Дерево 3D' }).click()
  await expect(page.locator('.tree-leaf[data-action] path.leaf-action')).toHaveCount(1)
})

test('queued modes stay fixed and a failed agent pauses the next chat question', async ({ page, app }) => {
  await enter(page, app.url)
  await ask(page, 'Поток')
  await expect(page.locator('[data-at=pending]')).toHaveCount(2)
  app.chunk('Первый ответ')
  const field = page.locator('#input')
  await chooseMode(page)
  await field.fill('Создай сломанный скрипт ~/broken.py без запуска')
  await field.press('Control+Enter')
  await chooseMode(page, 'chat')
  await field.fill('Что произошло?')
  await field.press('Control+Enter')
  await chooseMode(page)
  await field.fill('Следующая задача')
  const queue = page.locator('.question-queue')
  await queue.locator('summary').click()
  await expect(queue.locator('li small')).toHaveText(['Агент', 'Чат'])
  app.end()
  await expect(queue.locator('summary')).toContainText('На паузе · 1')
  await expect(page.locator('.execution-badge[data-outcome=failed]')).toBeVisible()
  expect(existsSync(app.dir + '/broken.py')).toBe(false)
  const next = page.waitForRequest('**/send')
  await page.getByRole('button', { name: 'Продолжить очередь' }).click()
  expect((await next).postDataJSON().selection).toBeUndefined()
  await saved(page)
  await expect(queue).toHaveCount(0)
  await expect(field).toHaveValue('Следующая задача')
  await expect(page.locator('.turn-picker')).toHaveAttribute('data-mode', 'agent')
})

test('a local host without the turn protocol cannot silently fall back to implicit actions', async ({
  page,
  app,
}) => {
  const requests: string[] = []
  page.on('request', (req) => {
    if (['/send', '/turn'].includes(new URL(req.url()).pathname)) requests.push(req.url())
  })
  await page.route('**/catalog', async (route) => {
    const data = await (await route.fetch()).json()
    delete data.turnProtocol
    delete data.agentAvailable
    await route.fulfill({ json: data })
  })
  await enter(page, app.url)
  await expect(page.locator('.turn-picker')).toHaveCount(0)
  const prompt = 'Создай скрипт ~/task.py'
  await page.fill('#input', prompt)
  await expect(page.locator('#send')).toBeDisabled()
  await page.press('#input', 'Enter')
  await expect(page.locator('#input')).toHaveValue(prompt)
  await expect(page.getByText(/Перезапустите локальный сервер/)).toBeVisible()
  expect(requests).toEqual([])
  expect(app.calls).toHaveLength(0)
})

test('a failed traceback can reconnect the exact program without losing a draft or resending', async ({
  page,
  app,
}) => {
  const id = app.seed(2)
  const chat = app.read(id)
  const question = `Last login: Mon Dec 28 09:15:11 on ttys000
➜  ~ python3 ~/demo.py
Traceback (most recent call last):
  File "/Users/demo/demo.py", line 7, in main
    page.clear_lines()
TypeError: clear_lines() takes 0 positional arguments but 1 was given
➜  ~

и я бы добавил чтобы он прокручивал страницу мгновенно по клику вниз`
  for (const turn of chat.turns) {
    turn.question = question
    turn.execution = { mode: 'agent', outcome: 'needs_input' }
  }
  app.save(chat)
  const calls: unknown[] = []
  let release!: () => void
  const dialog = new Promise<void>((ready) => {
    release = ready
  })
  await page.route('**/files', async (route) => {
    const body = route.request().postDataJSON()
    if (body.action !== 'chooseProgram') return route.continue()
    calls.push(body)
    await dialog
    await route.fulfill({
      json: { file: { managed: true, name: '~/demo.py', version: 'a'.repeat(64), source: null } },
    })
  })
  await enter(page, app.url)
  await page.goto(new URL(app.url).origin + '/?chat=' + id + '&branch=root')
  const open = page.getByRole('button', { name: 'Подключить файл', exact: true })
  const field = page.locator('#input')
  await expect(open).toHaveCount(1)
  await field.fill('Оставить черновик')
  await open.click()
  await expect(field).toHaveValue('Оставить черновик')
  expect(calls).toHaveLength(0)
  await field.fill('')
  await open.click()
  await expect.poll(() => calls).toEqual([{ action: 'chooseProgram', id, branch: 'root', turn: 't1' }])
  await field.fill('Другой вопрос')
  release()
  await expect(open).toBeEnabled()
  await expect(field).toHaveValue('Другой вопрос')
  await expect(page.locator('.file-chip')).toHaveCount(0)
  await field.fill('')
  await open.click()
  await expect(page.locator('.file-chip')).toContainText('~/demo.py')
  await expect(page.locator('.turn-picker')).toHaveAttribute('data-mode', 'agent')
  await expect(field).toHaveValue(question)
  await expect(open).toHaveCount(0)
  expect(app.calls).toHaveLength(0)
  expect(app.read(id).turns).toHaveLength(2)
})

test('agent answers a question directly without a tool or mode change', async ({ page, app }) => {
  await enter(page, app.url)
  await chooseMode(page)
  await ask(page, 'Почему небо голубое?')
  await saved(page)
  await expect(page.locator('.turn-picker')).toHaveAttribute('data-mode', 'agent')
  await expect(page.locator('.answer .execution-badge[data-outcome=completed]')).toBeVisible()
  await expect(page.locator('.answer .action-glyph, .execution-actions, .turn-scope')).toHaveCount(0)
  await expect(page.locator('.answer .content')).not.toBeEmpty()
  expect(app.calls).toHaveLength(1)
  await page.reload()
  await expect(page.locator('.answer .execution-badge[data-outcome=completed]')).toBeVisible()
})

test('agent asks for a missing program and can transfer the question without submitting or writing', async ({
  page,
  app,
}) => {
  await enter(page, app.url)
  await chooseMode(page)
  const prompt = 'Запусти'
  await ask(page, prompt)
  await saved(page)
  await expect(page.locator('.execution-badge[data-outcome=needs_input]')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Уточнить', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Обсудить в чате' }).click()
  await expect(page.locator('.turn-picker')).toHaveAttribute('data-mode', 'chat')
  await expect(page.locator('#input')).toHaveValue(prompt)
  expect(app.calls).toHaveLength(0)
})

test('old chat-only preference migrates without starting an agent or losing its limits', async ({
  page,
  app,
}) => {
  await page.addInitScript(() => {
    if (window === window.top)
      localStorage.setItem(
        'kepos.agent.v1',
        JSON.stringify({
          strategy: 'chat',
          maxRepairs: 4,
          checkSeconds: 3,
          thinking: false,
        }),
      )
  })
  await enter(page, app.url)
  await expect(page.locator('.turn-picker')).toHaveAttribute('data-mode', 'chat')
  const next = page.waitForRequest('**/send')
  await ask(page, 'Создай скрипт ~/task.py без запуска')
  await saved(page)
  expect((await next).postDataJSON()).toMatchObject({ replyThinking: false })
  expect(existsSync(app.dir + '/task.py')).toBe(false)
  // Plain chat never reads the agent preferences. Opening settings migrates them.
  await page.click('#settings')
  await page.locator('#preferences .agent-tab').click()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kepos.agent.v2')!))).toEqual({
    strategy: 'repair',
    maxRepairs: 4,
    checkSeconds: 3,
    thinking: false,
  })
})

for (const recover of [false, true])
  test('lost receipt after publication · ' + (recover ? 'verified' : 'unknown'), async ({ page, app }) => {
    await enter(page, app.url)
    await chooseMode(page)
    let submissions = 0
    if (!recover) await page.route('**/receipt', (route) => route.abort())
    await page.route('**/turn', async (route) => {
      submissions++
      const response = await route.fetch()
      const lines = (await response.text()).trimEnd().split('\n')
      expect(JSON.parse(lines.pop()!).type).toBe('result')
      await route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: lines.join('\n') + '\n' })
    })
    const prompt = 'Создай скрипт ~/task.py без запуска'
    await ask(page, prompt)
    if (recover) {
      await expect(page.locator('#notice')).toContainText('Ответ найден в истории')
      await expect(page.locator('#input')).toHaveValue('')
      await expect(page.locator('.question-queue')).toHaveCount(0)
      expect(readFileSync(app.dir + '/task.py', 'utf8')).toBe('print(1)\n')
      expect(submissions).toBe(1)
      expect(app.count()).toBe(1)
      return
    }
    await expect(page.locator('.question-queue [role=alert]')).toContainText('неизвестен')
    expect(readFileSync(app.dir + '/task.py', 'utf8')).toBe('print(1)\n')
    await expect(page.locator('#input')).toHaveValue(prompt)
    await page.press('#input', 'Enter')
    await expect(page.locator('#notice')).toContainText('Сверьте историю')
    await page.getByRole('button', { name: 'Результат проверен' }).click()
    await expect(page.locator('.question-queue')).toHaveCount(0)
    expect(submissions).toBe(1)
    expect(app.count()).toBe(1)
  })

test('owner can leave the tab during a background queue, reconnect and jump to a saved result', async ({
  page,
  app,
  context,
}) => {
  await enter(page, app.url)
  await page.fill('#input', 'Поток')
  await page.click('#openTasks')
  const panel = page.locator('#taskCenter')
  await panel.getByText('Выполнить в фоне').click()
  await expect(panel.locator('.job-card[data-state=running]')).toHaveCount(1)
  await panel.getByLabel('Текст задачи').fill('Продолжение')
  await panel.getByText('Выполнить в фоне').click()
  await expect(panel.locator('.job-card[data-state=queued]')).toHaveCount(1)
  const other = await context.newPage()
  await page.close()
  app.chunk('Ответ, пока вкладка была закрыта')
  await enter(other, app.url)
  await other.click('#openTasks')
  await expect(other.locator('.job-preview')).toContainText('пока вкладка была закрыта')
  app.end()
  await expect(other.locator('.job-card[data-state=completed]')).toHaveCount(2)
  await other.getByRole('button', { name: 'Открыть ответ' }).first().click()
  await expect(other.locator('.answer')).toHaveCount(2)
  await expect(other.locator('.answer').first()).toContainText('пока вкладка была закрыта')
  expect(app.calls.map((c) => c.request)).toEqual(['Поток', 'Продолжение'])
  expect(app.count()).toBe(1)
  await other.close()
})

test('background queue links a named task to the exact edit without starting more work', async ({
  page,
  app,
}) => {
  await enter(page, app.url)
  await page.fill('#input', 'Поток')
  await page.click('#openTasks')
  const panel = page.locator('#taskCenter')
  const submit = panel.getByText('Выполнить в фоне')
  await submit.click()
  await expect(panel.locator('.job-card[data-state=running]')).toHaveCount(1)
  await panel.getByRole('button', { name: 'Выбрать «Агент»' }).click()
  const create = 'Создай demo.py без запуска'
  const edit = 'Исправь его без запуска'
  const run = 'Запусти demo.py'
  for (const prompt of [create, edit, 'Создай other.py без запуска', run]) {
    await panel.getByLabel('Текст задачи').fill(prompt)
    await submit.click()
    await expect(panel.locator('.job-card > p').filter({ hasText: prompt })).toBeVisible()
  }
  const card = (text: string) =>
    panel.locator('article').filter({ has: page.locator('p').filter({ hasText: text }) })
  const source = card(run).getByRole('button', { name: 'Файл из задачи ' + edit })
  await page.setViewportSize({ width: 360, height: 720 })
  await expect.poll(() => panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(2)
  await source.click()
  await expect(card(edit)).toBeFocused()
  await card(edit).locator('.job-source').focus()
  await page.keyboard.press('Enter')
  await expect(card(create)).toBeFocused()
  await card(run).getByText('Отменить').click()
  await card(edit).getByText('Отменить').click()
  await card(edit).getByText('Убрать из журнала').click()
  await expect(card(run)).toContainText('Исходная задача удалена')
  await expect(source).toHaveCount(0)
  expect(app.calls).toHaveLength(1)
})

test('file set requires explicit agent scope, review and separate publication', async ({ page, app }) => {
  await enter(page, app.url)
  await page.fill('#input', 'Собери пример из пары модулей на Python')
  await page.click('#openTasks')
  const panel = page.locator('#taskCenter')
  await panel.getByText('Несколько файлов').click()
  await panel.getByText('Включить режим «Агент»').click()
  await panel.getByText('Предложить файлы').click()
  await expect(panel.locator('#fileNames')).toHaveValue('main.py\nhelper.py')
  expect(app.calls).toHaveLength(1)
  await panel.locator('#fileNames').fill('main.py\nutils.py')
  await panel.getByText('Подготовить изменения').click()
  await expect(panel.locator('details')).toHaveCount(2)
  await panel.locator('summary').first().click()
  await expect(panel.locator('pre').first()).toContainText('print(1)')
  expect(app.count()).toBe(0)
  expect(existsSync(app.dir + '/files')).toBe(false)
  await page.setViewportSize({ width: 360, height: 720 })
  await expect.poll(() => panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(2)
  await panel.getByText('Подтвердить запись').click()
  await panel.getByText('Открыть ответ').click()
  await expect(page.locator('.answer')).toHaveCount(1)
  await expect(page.locator('.answer .execution-badge')).toContainText('Файлы сохранены')
  await expect(page.locator('.answer')).not.toContainText('print(1)')
  const id = new URL(page.url()).searchParams.get('chat')!
  const folder = app.dir + '/Library/Application Support/QwenRunner/conversations/files/' + id + '/root/'
  expect(readFileSync(folder + 'utils.py', 'utf8')).toBe('print(1)\n')
  expect(existsSync(folder + 'helper.py')).toBe(false)
  expect(JSON.stringify(app.read(id))).not.toContain('print(1)')
  await page.reload()
  await expect(page.locator('.answer .execution-badge')).toContainText('Файлы сохранены')
})

test('compare answers from the same head, return with a draft and switch to thinking', async ({
  page,
  app,
}) => {
  await enter(page, app.url)
  await ask(page, 'Исходный вопрос')
  await saved(page)
  const fork = page.locator('article.answer').last().getByRole('button', { name: /Ветка/ })
  await page.fill('#input', 'Поток')
  await fork.click()
  await page.getByLabel('Сравнить ответы').check()
  await expect(page.locator('#value')).toHaveValue('Поток')
  await page.fill('#value', 'Другой вопрос')
  await page.click('#apply')
  await expect(page.locator('#feedback')).toContainText('другой черновик')
  expect(app.calls).toHaveLength(1)
  await page.fill('#value', 'Поток')
  await page.click('#apply')
  await expect(page.locator('.answer [data-at=pending]')).toHaveCount(1)
  app.chunk('Вариант **первый**')
  app.end()
  await saved(page)
  await page.locator('.branch-bar>button').click()
  await expect(page.locator('#input')).toHaveValue('Поток')
  expect(app.calls).toHaveLength(2)
  await options(page)
  await page.getByRole('button', { name: 'Обдумать', exact: true }).click()
  await page.keyboard.press('Escape')
  await page.press('#input', 'Enter')
  await expect(page.locator('.answer [data-at=pending]')).toHaveCount(1)
  app.chunk('Вариант **второй**')
  app.end()
  await saved(page)
  expect(app.calls[2].messages).toEqual(app.calls[1].messages)
  await page.locator('.compare-open').click()
  const modal = page.locator('#compareAnswers')
  await expect(modal.locator('.content strong')).toHaveText(['второй', 'первый'])
  await expect(modal.locator('section small')).toContainText(['Обдумать', 'Сразу'])
  await page.keyboard.press('Escape')
  await page.locator('.branch-bar > div button[aria-pressed=false]').first().click()
  await expect(page.locator('article.answer').last()).toContainText('первый')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('.compare-open').click()
  await expect(modal.locator('.content strong')).toHaveText(['второй', 'первый'])
  await expect(modal.locator('section small')).toContainText(['Обдумать', 'Сразу'])
  expect(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  expect(app.calls).toHaveLength(3)
})

test('mobile reading keeps a draft and touch selection docks away from the quote, moves and resets', async ({
  page,
  app,
}) => {
  await page.setViewportSize({ width: 390, height: 812 })
  const id = app.seed(4)
  const target = new URL(app.url)
  target.searchParams.set('chat', id)
  await enter(page, target.href)
  const text = 'Останется в чате'
  await page.locator('#input').fill(text)
  const answer = 'article.answer[data-index="2"]'
  await page.locator(answer).evaluate((el) => el.scrollIntoView({ block: 'start' }))
  const initial = await page.locator('#feed').evaluate((el) => el.clientHeight)
  await page.click('#focusMode')
  await expect(page.locator('#input')).toBeHidden()
  await expect(page.getByRole('button', { name: 'К чату', exact: true })).toBeVisible()
  expect(await page.locator('#feed').evaluate((el) => el.clientHeight)).toBeGreaterThan(initial + 60)
  await expect(page.locator(answer)).toBeInViewport()
  const quote = answer + ' strong:first-of-type'
  await page
    .locator(quote)
    .last()
    .evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await select(page, quote)
  const toolbar = page.locator('#selection')
  const grip = page.locator('.selection-handle')
  const bounds = async () => (await toolbar.boundingBox())!
  const start = await bounds()
  expect(start.y).toBeGreaterThan(700)
  const h = (await grip.boundingBox())!
  await page.mouse.move(h.x + 15, h.y + 16)
  await page.mouse.down()
  // Native selection handles can publish new bounds between two drag events.
  await page.evaluate(() => document.dispatchEvent(new Event('selectionchange')))
  await page.mouse.move(h.x + 22, h.y - 304, { steps: 8 })
  await page.mouse.up()
  const moved = await bounds()
  expect(moved.y).toBeCloseTo(start.y - 320, 0)
  expect(await page.evaluate(() => getSelection()?.toString())).toBe('пример')
  await page.click('.pick-marker')
  await expect(page.locator('.marker-palette')).toBeVisible()
  await page.setViewportSize({ width: 320, height: 610 })
  await expect.poll(async () => (await bounds()).y).toBeLessThan(400)
  const within = await bounds()
  expect(within.x).toBeGreaterThanOrEqual(0)
  expect(within.x + within.width).toBeLessThanOrEqual(320)
  expect(await toolbar.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  await page.setViewportSize({ width: 390, height: 812 })
  await page.evaluate(() => getSelection()?.removeAllRanges())
  await page.click('#focusMode')
  await expect(page.locator('#input')).toHaveValue(text)
  await page.reload()
  await page
    .locator(quote)
    .last()
    .evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await select(page, quote)
  await expect.poll(async () => (await bounds()).y).toBeCloseTo(moved.y, 0)
  await grip.dblclick()
  await expect.poll(async () => (await bounds()).y).toBeCloseTo(start.y, 0)
  await page.click('#remember')
  await expect(toolbar).toBeHidden()
  await expect(page.locator('#count')).toHaveText('2')
})

test('mobile owner resumes a paged branch at the same line and explicit links take priority', async ({
  page,
  app,
}) => {
  const id = app.seed(45)
  const chat = app.read(id)
  const branch = randomUUID()
  chat.branches.push({
    id: branch,
    parent: 'root',
    at: 't40',
    title: 'Тема',
    quote: 'Разберём',
    side: 'answer',
    start: 0,
  })
  chat.turns.push({
    id: 'extra',
    branch,
    question: 'Сохранённый вопрос',
    answer: 'Ответ в ветке',
    model: 'llama',
  })
  app.save(chat)
  await page.setViewportSize({ width: 390, height: 812 })
  const url = new URL(app.url)
  // Adapt the isolated local fixture to the authenticated owner transport.
  await page.route(url.origin + '/**', async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue()
    const response = await route.fetch()
    const html = (await response.text()).replace('<html ', '<html data-ekza="true" data-remote="true" ')
    await route.fulfill({ response, body: html })
  })
  await page.addInitScript((session) => {
    window.ekzaKepos = {
      resumeKey: 'isolated-host',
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
  const path = '/?chat=' + id + '&branch=' + branch
  await page.goto(url.origin + path)
  await page.click('#earlier')
  await page.click('#focusMode')
  const answer = page.locator('article.answer[data-index="3"]')
  await answer.evaluate((el) => {
    el.scrollIntoView({ block: 'start' })
    document.querySelector('#feed')!.scrollTop += 230
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const before = await answer.evaluate((el) => el.getBoundingClientRect().top)
  const cursor = await page.evaluate(() => localStorage.getItem('kepos.ekza.cursor.v1.isolated-host'))
  expect(cursor).toContain(branch)
  expect(cursor).not.toContain('Сохранённый вопрос')
  expect(cursor).not.toContain(url.hash.slice(1))
  await page.goto(url.origin)
  await expect(page).toHaveURL(url.origin + path)
  await expect(page.locator('#focusMode')).toHaveAttribute('aria-pressed', 'true')
  await expect(answer).toBeInViewport()
  await expect
    .poll(async () => await answer.evaluate((el) => el.getBoundingClientRect().top))
    .toBeCloseTo(before, 0)
  await page.goto(url.origin + '/?chat=' + id + '&branch=root&turn=t2&side=answer')
  await expect(page.locator('article.answer[data-index="2"]')).toBeInViewport()
  await expect(page.locator('#input')).toBeVisible()
})

test('edit and reorder waiting questions on mobile without changing a composer draft', async ({
  page,
  app,
}) => {
  await page.setViewportSize({ width: 360, height: 720 })
  await enter(page, app.url)
  await ask(page, 'Поток')
  await expect(page.locator('[data-at=pending]')).toHaveCount(2)
  const field = page.locator('#input')
  const queue = page.locator('.question-queue')
  for (const question of ['Сначала', 'Потом', 'Удалить']) {
    await field.fill(question)
    await field.press('Control+Enter')
  }
  await field.fill('Отдельный черновик')
  await queue.locator('summary').click()
  const button = (name: string) => queue.getByRole('button', { name, exact: true })
  await expect(button('Переместить выше 1')).toBeDisabled()
  await button('Переместить ниже 1').click()
  await button('Убрать вопрос 3 из очереди').click()
  await expect(queue.locator('li span')).toHaveText(['Потом', 'Сначала'])
  await button('Изменить вопрос 1').click()
  const editor = queue.getByRole('textbox')
  await editor.fill('Не сохранять')
  await editor.press('Escape')
  await expect(queue.locator('li span')).toHaveText(['Потом', 'Сначала'])
  await button('Изменить вопрос 1').click()
  await editor.fill('   ')
  await expect(button('Сохранить')).toBeDisabled()
  await editor.fill('Новый первый')
  await expect.poll(() => queue.locator('ol').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  app.chunk('Готово')
  app.end()
  await expect(queue.locator('summary')).toContainText('На паузе')
  await expect(editor).toHaveValue('Новый первый')
  expect(app.calls).toHaveLength(1)
  await editor.press('Control+Enter')
  await expect(queue.locator('li span')).toHaveText(['Новый первый', 'Сначала'])
  await button('Продолжить очередь').click()
  await expect.poll(() => app.calls.map((c) => c.request)).toEqual(['Поток', 'Новый первый', 'Сначала'])
  await expect(queue).toHaveCount(0)
  await expect(field).toHaveValue('Отдельный черновик')
})

test('background queue editing survives reload and only dispatches the remaining questions in order', async ({
  page,
  app,
}) => {
  await enter(page, app.url)
  await page.fill('#input', 'Поток')
  await page.click('#openTasks')
  const panel = page.locator('#taskCenter')
  const submit = panel.getByText('Выполнить в фоне')
  await submit.click()
  await expect(panel.locator('[data-state=running]')).toHaveCount(1)
  const queued = panel.locator('.job-card[data-state=queued]')
  for (const question of ['Один', 'Два', 'Три']) {
    await panel.getByLabel('Текст задачи').fill(question)
    await submit.click()
    await expect(queued.filter({ hasText: question })).toHaveCount(1)
  }
  await panel.getByRole('button', { name: 'Переместить выше 2' }).click()
  await expect(queued.locator('p')).toHaveText(['Два', 'Один', 'Три'])
  await panel.getByRole('button', { name: 'Изменить вопрос 1' }).click()
  await panel.getByLabel('Вопрос в очереди').fill('Новый текст')
  await panel.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(queued.locator('p')).toHaveText(['Новый текст', 'Один', 'Три'])
  await panel.getByRole('button', { name: 'Убрать вопрос 3 из очереди' }).click()
  await expect(queued).toHaveCount(2)
  await page.reload()
  await page.click('#openTasks')
  await expect(queued.locator('p')).toHaveText(['Новый текст', 'Один'])
  app.chunk('Сохранено')
  app.end()
  await expect(panel.locator('[data-state=completed]')).toHaveCount(3)
  expect(app.calls.map((c) => c.request)).toEqual(['Поток', 'Новый текст', 'Один'])
})

test('a started background job keeps its original question and the editor lets the user copy the unsaved revision', async ({
  page,
  app,
}) => {
  await enter(page, app.url)
  await page.fill('#input', 'Поток')
  await page.click('#openTasks')
  const panel = page.locator('#taskCenter')
  const submit = panel.getByText('Выполнить в фоне')
  await submit.click()
  await expect(panel.locator('[data-state=running]')).toHaveCount(1)
  await panel.getByLabel('Текст задачи').fill('До правки')
  await submit.click()
  await panel.getByRole('button', { name: 'Изменить вопрос 1' }).click()
  const draft = panel.getByLabel('Вопрос в очереди')
  await draft.fill('Ещё пишу')
  app.chunk('Готово')
  app.end()
  await expect(panel.locator('[data-state=completed]')).toHaveCount(2)
  await expect(draft).toHaveValue('Ещё пишу')
  await expect(panel.getByText(/Правка не применена/)).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Сохранить', exact: true })).toBeDisabled()
  expect(app.calls.map((c) => c.request)).toEqual(['Поток', 'До правки'])
})

test('Art stream plays without inference, keeps a topic, saves and discusses on mobile', async ({
  app,
  page,
}) => {
  await enter(page, app.url)
  await page.fill('#input', 'Мой черновик')
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  const title = box.locator('h3')
  await expect(title).toBeVisible()
  const first = await title.innerText()
  const topic = await box.locator('.art-index span').textContent()
  await page.keyboard.press('Space')
  await expect(box.getByRole('button', { name: 'Продолжить' })).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(title).not.toHaveText(first)
  await expect(box.locator('.art-index span')).toHaveText(topic!)
  await page.keyboard.press('ArrowUp')
  await expect(box.locator('.art-index span')).not.toHaveText(topic!)
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(title).toHaveText(first)
  await page.keyboard.press('s')
  await expect(box.getByText('В избранном')).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(box.getByRole('alert')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('#input')).toHaveValue('Мой черновик')
  await page.fill('#input', '')
  await page.click('#openArtBox')
  await expect(page.locator('#artBox h3')).toHaveText(first)
  await page.keyboard.press('Escape')
  await page.click('#openArtStream')
  await page.setViewportSize({ width: 375, height: 760 })
  await expect(title).toBeVisible()
  expect(await box.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await box.getByText('Обсудить').click()
  await expect(page.locator('#input')).toBeVisible()
  await expect(page.locator('#input')).toHaveValue(/Помоги разобраться/)
  expect(app.calls).toHaveLength(0)
  expect(app.count()).toBe(0)
})

test('Art ASCII follows reduced motion until opted in and respects pause in a narrow laptop window', async ({
  app,
  page,
}) => {
  await page.setViewportSize({ width: 710, height: 768 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await enter(page, app.url)
  await page.click('#showHistory')
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  const motion = box.getByRole('button', { name: 'Анимация ASCII' })
  const canvas = box.locator('.art-stage canvas')
  const moving = () =>
    canvas.evaluate(async (node: HTMLCanvasElement) => {
      const first = node.toDataURL()
      await new Promise((resolve) => setTimeout(resolve, 220))
      return node.toDataURL() !== first
    })
  await expect(box.locator('.art-source')).toBeVisible()
  await expect(canvas).toBeVisible()
  await expect(motion).toHaveAttribute('aria-pressed', 'false')
  await expect(box.locator('.art-unread')).toHaveCSS('opacity', '1')
  expect(await moving()).toBe(false)
  await motion.click()
  await expect.poll(moving).toBe(true)
  await box.getByRole('button', { name: 'Пауза' }).click()
  await expect.poll(moving).toBe(false)
  await page.keyboard.press('Escape')
  await page.click('#openArtStream')
  await expect(motion).toHaveAttribute('aria-pressed', 'true')
  await motion.click()
  await expect(motion).toHaveAttribute('aria-pressed', 'false')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(motion).toHaveAttribute('aria-pressed', 'true')
})

test('Art keeps moving as text when the browser loses its canvas and recovers on restore', async ({
  app,
  page,
}) => {
  await enter(page, app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  const canvas = box.locator('.art-stage canvas')
  const glyphs = box.locator('.art-glyphs')
  await expect(box.locator('.art-source')).toBeVisible()
  await canvas.dispatchEvent('contextlost')
  await expect(glyphs).toHaveText(/\S/)
  const first = await glyphs.textContent()
  await expect.poll(async () => (await glyphs.textContent()) !== first).toBe(true)
  await canvas.dispatchEvent('contextrestored')
  await expect(glyphs).toBeEmpty()
})

test('Art fullscreen preserves the card, keyboard controls and pause across native exit', async ({
  app,
  page,
}) => {
  await enter(page, app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  const title = await box.locator('h3').innerText()
  await box.getByRole('button', { name: 'Пауза', exact: true }).click()
  await box.getByRole('button', { name: 'На весь экран' }).click()
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.className)).toBe('art-frame')
  await expect(box.locator('.art-modes')).toBeHidden()
  await expect(box.locator('.art-actions')).toBeHidden()
  await expect(box.locator('h3')).toHaveText(title)
  await expect(box.getByRole('button', { name: 'Продолжить' })).toBeVisible()
  await page.evaluate(() => document.exitFullscreen())
  await expect(box.locator('.art-modes')).toBeVisible()
  await expect(box.locator('h3')).toHaveText(title)
  await expect(box.getByRole('button', { name: 'Продолжить' })).toBeVisible()
  await page.keyboard.press('f')
  await expect(box.getByRole('button', { name: 'Выйти из полноэкранного режима' })).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect(box.locator('h3')).not.toHaveText(title)
  await page.keyboard.press('Escape')
  await expect(box.locator('.art-modes')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(box).toBeHidden()
})

test('Art fullscreen keeps a discovery question and respects typing and text mode', async ({ app, page }) => {
  await enter(page, app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Модель', { exact: true }).click()
  await box.getByRole('button', { name: 'За горизонтом' }).click()
  await expect(box.locator('.art-index span')).toHaveText('Палинология')
  const question = box.getByLabel('Следующий вопрос')
  await question.fill('Тема ')
  await question.press('f')
  await expect(question).toHaveValue('Тема f')
  await box.locator('.art-type').click()
  await page.keyboard.press('f')
  await expect(box.locator('.art-subject')).toBeHidden()
  await expect(question).toBeHidden()
  await expect(box.locator('canvas')).toHaveCount(0)
  await expect(box.locator('.art-index span')).toHaveText('Палинология')
  await page.keyboard.press('f')
  await expect(question).toBeVisible()
  await expect(question).toHaveValue('Тема f')
  await expect(box.locator('.art-type')).toHaveAttribute('aria-pressed', 'true')
})

test('Art fullscreen works inside the tab when mobile fullscreen is denied', async ({ app, page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await enter(page, app.url)
  await page.click('#showHistory')
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.locator('.art-frame').evaluate((node) => {
    node.requestFullscreen = () => Promise.reject(new Error('Unavailable'))
  })
  await box.getByRole('button', { name: 'На весь экран' }).click()
  await expect(box.locator('.art-modes')).toBeHidden()
  await box.getByRole('button', { name: 'Пауза', exact: true }).click()
  await expect(box.locator('h3')).toBeVisible()
  await box.getByRole('button', { name: 'Выйти из полноэкранного режима' }).click()
  await expect(box.getByRole('button', { name: 'Продолжить' })).toBeVisible()
  await expect(box.locator('.art-modes')).toBeVisible()
  expect(await box.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
})

test('Art reader swipes, saves and resumes a discussion on a narrow phone', async ({ app, page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await enter(page, app.url)
  await page.click('#showHistory')
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  const stage = box.locator('.art-stage')
  const first = await box.locator('h3').innerText()
  await expect(page).toHaveTitle('Kepos · Flow')
  await expect(box.locator('canvas')).toHaveCount(0)
  await expect(box.locator('.art-type')).toHaveText('ASCII')
  await expect(box.locator('.art-unread')).toBeEmpty()
  await box.getByRole('button', { name: 'Пауза' }).click()
  await stage.dispatchEvent('touchstart', { touches: [{ identifier: 1, clientX: 240, clientY: 160 }] })
  await stage.dispatchEvent('touchend', { changedTouches: [{ identifier: 1, clientX: 60, clientY: 164 }] })
  await expect(box.locator('h3')).not.toHaveText(first)
  const second = await box.locator('h3').innerText()
  await box.getByRole('button', { name: 'Сохранить' }).click()
  await expect(box.locator('.art-actions button').first()).toHaveAttribute('aria-pressed', 'true')
  await box.getByText('Обсудить').click()
  await expect(page).not.toHaveTitle('Kepos · Flow')
  expect(await page.locator('#input').inputValue()).toContain(second)
  await page.click('#showHistory')
  await page.click('#openArtStream')
  await expect(box.locator('h3')).toHaveText(second)
  await expect(box.locator('.art-actions button').first()).toHaveAttribute('aria-pressed', 'true')
  await expect(box.getByRole('button', { name: 'Продолжить' })).toBeVisible()
  expect(await box.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await box.getByRole('button', { name: 'Только текст' }).click()
  await expect(box.locator('canvas')).toBeVisible()
  await expect(box.locator('h3')).toHaveText(second)
  expect(app.calls).toHaveLength(0)
})

test('Art reader forks from a saved reply only on explicit submit and keeps the parent draft', async ({
  app,
  page,
}) => {
  await enter(page, app.url)
  await ask(page, 'Как работает Modbus?')
  await saved(page)
  await page.fill('#input', 'Остаться в исходном чате')
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  const title = await box.locator('h3').innerText()
  const body = await box.locator('.art-readable').textContent()
  const source = await box.locator('.art-source').innerText()
  await box.getByText('Ветка').click()
  await expect(page.locator('#actionTitle')).toContainText('Ветка от последнего ответа')
  await expect(page.locator('#snippet')).toContainText(title)
  await page.keyboard.press('Escape')
  await expect(page.locator('.tree')).toHaveCount(1)
  await page.click('#openArtStream')
  await expect(box.locator('h3')).toHaveText(title)
  await box.getByText('Ветка').click()
  await page.fill('#value', 'Как связать эти идеи?')
  await page.click('#apply')
  await expect(page.locator('.tree')).toHaveCount(2)
  await saved(page)
  expect(app.calls).toHaveLength(2)
  for (const part of [title, body!, source, 'Как связать эти идеи?'])
    expect(app.calls[1].request).toContain(part)
  await page.locator('.tree .title').first().click()
  await expect(page.locator('#input')).toHaveValue('Остаться в исходном чате')
})

test('Art live collection alternates stored cards, a chosen subject and a surprise without recording previews', async ({
  app,
  page,
}) => {
  const shown: string[] = []
  page.on('request', (req) => {
    if (new URL(req.url()).pathname !== '/art/stream') return
    const data = req.postDataJSON()
    if (data.action === 'record') shown.push(data.card.topic)
  })
  await enter(page, app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  async function mix() {
    await box.locator('.art-mix summary').click()
    await box.getByText('Снять выбор').click()
    await box.getByLabel('Добавить тему').fill('Лес')
    await box.getByText('Начать', { exact: true }).click()
  }
  await mix()
  await expect.poll(() => app.calls.length).toBe(1)
  expect(shown).toEqual([])
  expect(JSON.parse(app.calls[0].request).тема).toBe('Лес')
  const next = box.getByLabel('Следующая карточка')
  await next.click()
  await expect(box.locator('.art-index span')).toHaveText('Лес')
  await expect.poll(() => app.calls.length).toBe(2)
  expect(JSON.parse(app.calls[1].request)['исключить области']).toEqual(['Лес'])
  await next.click()
  await expect.poll(() => shown).toEqual(['Лес', 'За горизонтом'])
  await box.getByLabel('Предыдущая карточка').click()
  await page.keyboard.press('Escape')
  await page.reload()
  await page.click('#openArtStream')
  await mix()
  await expect(box.locator('h3')).toContainText('Годичные кольца')
  expect(shown).toEqual(['Лес', 'За горизонтом'])
})

test('Art collection validates custom subjects, stays usable on a phone and recovers when the model is busy', async ({
  app,
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await enter(page, app.url)
  await page.click('#showHistory')
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  const panel = box.locator('.art-mix')
  await panel.locator('summary').click()
  const draft = panel.getByLabel('Добавить тему')
  await draft.fill('Море, Лес, Поле')
  const start = panel.getByText('Начать', { exact: true })
  await expect(start).toBeDisabled()
  await expect(panel.getByRole('alert')).toBeVisible()
  await panel.getByText('Снять выбор').click()
  await draft.fill('Море, Лес, лес')
  await expect(panel.getByText('Темы · 2/8')).toBeVisible()
  expect(await panel.locator('form').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.route('**/art/stream', (route) => {
    const data = route.request().postDataJSON()
    if (data.action === 'collection' && data.request.index === 1)
      return route.fulfill({ status: 409, json: { error: 'busy' } })
    return route.continue()
  })
  await start.click()
  await box.getByLabel('Следующая карточка').click()
  await expect(box.getByRole('alert')).toContainText('Генерация недоступна')
  await box.getByLabel('Следующая карточка').click()
  await expect(box.locator('.art-index span')).toHaveText('За горизонтом')
  await panel.locator('summary').click()
  await panel.getByText('Без генерации').click()
  await expect(panel.locator('summary')).toContainText('Пополнять коллекцию')
})

test('Art explores an editorial card as a separate model trail and returns to the same favorite', async ({
  page,
  app,
}) => {
  await enter(page, app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  const title = box.locator('h3')
  await box.getByLabel('Следующая карточка').click()
  await expect(box.getByLabel('Предыдущая карточка')).toBeEnabled()
  await box.getByLabel('Пауза', { exact: true }).click()
  const original = await title.innerText()
  const body = await box.locator('.art-readable').textContent()
  const source = await box.locator('.art-source').textContent()
  await box.getByLabel('Сохранить', { exact: true }).click()
  await expect(box.getByLabel('В избранном')).toBeVisible()
  expect(app.calls).toHaveLength(0)
  await box.getByRole('button', { name: 'Развить тему' }).click()
  await expect(box.getByText('Модель', { exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(box.getByLabel('Своя тема')).toHaveValue(original)
  await expect(title).toContainText('Годичные кольца')
  const first = JSON.parse(app.calls[0].request)
  expect(first.тема).toBe(original)
  expect(first['исходная карточка']).toMatchObject({
    название: original,
    текст: body,
    источник: source!.slice(2),
  })
  const question = box.getByLabel('Следующий вопрос')
  await box.getByRole('button', { name: 'Изменить вопрос' }).click()
  await expect(question).toBeFocused()
  await expect(box.getByLabel('Продолжить', { exact: true })).toBeVisible()
  await question.fill('Как измеряют годичные кольца')
  await question.press('Enter')
  await expect(box.locator('.art-question')).toHaveText('Как измеряют годичные кольца?')
  const follow = JSON.parse(app.calls.at(-1)!.request)
  expect(follow['вопрос читателя']).toBe('Как измеряют годичные кольца?')
  expect(follow['карточка для уточнения']).toContain('Рисунок колец')
  const answerTitle = await title.innerText()
  await box.getByLabel('Следующая карточка').click()
  await expect(title).not.toHaveText(answerTitle)
  const continued = JSON.parse(app.calls.at(-1)!.request)
  expect(continued['вопрос читателя']).not.toBe('Как измеряют годичные кольца?')
  expect(continued['направление читателя']).toBe('Как измеряют годичные кольца?')
  expect(continued['исходная карточка']).toEqual(first['исходная карточка'])
  const total = app.calls.length
  await box.getByRole('button', { name: 'К подборке' }).click()
  await expect(title).toHaveText(original)
  await expect(box.getByLabel('В избранном')).toBeVisible()
  await expect(box.getByLabel('Продолжить', { exact: true })).toBeVisible()
  await expect(box.getByLabel('Предыдущая карточка')).toBeEnabled()
  expect(app.calls).toHaveLength(total)
  expect(app.count()).toBe(0)
})

test('Art can develop a generated card from a live mix without starring it or changing the mix', async ({
  page,
  app,
}) => {
  await enter(page, app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.locator('.art-mix summary').click()
  await box.getByText('Снять выбор').click()
  await box.getByLabel('Добавить тему').fill('Лес')
  await box.getByText('Начать', { exact: true }).click()
  await expect.poll(() => app.calls.length).toBe(1)
  await box.getByLabel('Следующая карточка').click()
  await expect(box.locator('.art-index span')).toHaveText('Лес')
  const title = await box.locator('h3').innerText()
  await page.setViewportSize({ width: 375, height: 720 })
  await box.getByRole('button', { name: 'Развить тему' }).click()
  await expect(box.locator('.art-index span')).toHaveText(title)
  const request = app.calls.map((c) => JSON.parse(c.request)).find((q) => q['исходная карточка'])
  expect(request['исходная карточка'].раздел).toBe('Лес')
  expect(request['вопрос читателя']).toBeUndefined()
  await expect(box.getByLabel('Следующий вопрос')).toBeVisible()
  expect(await box.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await box.getByText('Коллекция', { exact: true }).click()
  await expect(box.locator('h3')).toHaveText(title)
  await expect(box.locator('.art-mix summary')).toContainText('Живая коллекция')
  await expect(box.getByLabel('Сохранить', { exact: true })).toBeVisible()
  expect(app.count()).toBe(0)
})

test('Art retries rejected cards unattended and stops prefetch on pause and close', async ({ app, page }) => {
  const calls: number[][] = []
  await page.route('**/art/stream', (route) => {
    const req = route.request().postDataJSON().request
    if (!req?.discovery) return route.continue()
    calls.push([req.index, req.attempt, req.seed])
    if (!req.index && req.attempt === 2) return route.continue()
    return route.fulfill({ status: req.attempt === 1 ? 409 : 502, json: { cardIssue: 'duplicate' } })
  })
  await enter(page, app.url)
  await page.clock.install()
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Модель', { exact: true }).click()
  await box.getByRole('button', { name: 'За горизонтом' }).click()
  const status = box.getByRole('status')
  await expect(status).toContainText('Карточка уже встречалась.')
  await expect(status).toContainText('Автоповтор через 2 с')
  await expect(status.getByRole('button', { name: 'Повторить' })).toHaveCount(0)
  await box.getByRole('button', { name: 'Пауза', exact: true }).click()
  await page.clock.fastForward(60000)
  expect(calls).toHaveLength(1)
  await box.getByRole('button', { name: 'Продолжить', exact: true }).click()
  await expect(status).toContainText('Автоповтор через 2 с')
  await page.clock.fastForward(2100)
  await expect(status).toContainText('Модель занята.')
  await expect(status).toContainText('Автоповтор через 5 с')
  await page.clock.fastForward(5100)
  await expect(box.locator('.art-index span')).toHaveText('Палинология')
  await expect(status).toContainText('Автоповтор через 2 с')
  const seed = calls[0][2]
  expect(calls).toEqual([
    [0, 0, seed],
    [0, 1, seed],
    [0, 2, seed],
    [1, 0, seed],
  ])
  await box.getByRole('button', { name: 'Пауза', exact: true }).click()
  await page.clock.fastForward(60000)
  expect(calls).toHaveLength(4)
  await box.getByRole('button', { name: 'Продолжить', exact: true }).click()
  await expect(status).toContainText('Автоповтор')
  await page.clock.fastForward(2100)
  await expect(status).toContainText('Модель занята.')
  await page.keyboard.press('Escape')
  await expect(box).toHaveCount(0)
  await page.clock.fastForward(60000)
  expect(calls).toHaveLength(5)
})

test('Art retries a paused reader question without losing it or resuming playback', async ({ app, page }) => {
  const attempts: number[] = []
  const questions: string[] = []
  await page.route('**/art/stream', (route) => {
    const req = route.request().postDataJSON().request
    if (!req?.follow?.question) return route.continue()
    attempts.push(req.attempt)
    questions.push(req.follow.question)
    if (req.attempt < 2)
      return route.fulfill({ status: req.attempt ? 504 : 502, json: { cardIssue: 'off_topic' } })
    return route.continue()
  })
  await enter(page, app.url)
  await page.clock.install()
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Модель', { exact: true }).click()
  await box.getByRole('button', { name: 'За горизонтом' }).click()
  const field = box.getByLabel('Следующий вопрос')
  const question = 'Чем отличаются годичные кольца?'
  await field.fill(question)
  await field.press('Enter')
  await expect(box.getByRole('status')).toContainText('Ответ не соответствует вопросу.')
  await page.clock.fastForward(2100)
  await expect(box.getByRole('status')).toContainText('Автоповтор через 5 с')
  await page.clock.fastForward(5100)
  await expect(box.locator('.art-question')).toHaveText(question)
  await expect(box.getByRole('button', { name: 'Продолжить', exact: true })).toBeVisible()
  await page.clock.fastForward(60000)
  expect(attempts).toEqual([0, 1, 2])
  expect(questions).toEqual([question, question, question])
  await expect(box.locator('.art-index')).toContainText('002')
})

test('Art never loops on a missing model', async ({ app, page }) => {
  let calls = 0
  await page.route('**/art/stream', (route) => {
    if (!route.request().postDataJSON().request?.discovery) return route.continue()
    calls++
    return route.fulfill({ status: 424, json: {} })
  })
  await enter(page, app.url)
  await page.clock.install()
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Модель', { exact: true }).click()
  await box.getByRole('button', { name: 'За горизонтом' }).click()
  await expect(box.getByRole('status')).toContainText('Выберите другую')
  await page.clock.fastForward(60000)
  expect(calls).toBe(1)
})

test('Art horizon starts fresh without a topic and keeps custom entry optional', async ({ app, page }) => {
  const starts: number[] = []
  page.on('request', (req) => {
    if (new URL(req.url()).pathname !== '/art/stream') return
    const data = req.postDataJSON().request
    if (data?.discovery && data.index === 0 && !data.attempt) starts.push(data.seed)
  })
  await enter(page, app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Модель', { exact: true }).click()
  const topic = box.getByRole('textbox', { name: 'Своя тема' })
  await topic.fill('Бег')
  const horizon = box.getByRole('button', { name: 'За горизонтом' })
  await horizon.click()
  await expect(box.locator('.art-index span')).toHaveText('Палинология')
  await expect(topic).toHaveCount(0)
  await expect(box.getByRole('button', { name: 'Начать' })).toHaveCount(0)
  await horizon.click()
  await expect.poll(() => starts.length).toBe(2)
  expect(starts[1]).not.toBe(starts[0])
  await expect(box.locator('.art-index span')).toHaveText('Палинология')
  await box.getByRole('button', { name: 'Своя тема' }).click()
  await expect(topic).toHaveValue('')
  await topic.fill('Море')
  await box.getByRole('button', { name: 'Начать' }).click()
  await expect(box.locator('.art-index span')).toHaveText('Море')
})

test('Art discovery changes fields, follows a question, accepts intervention and returns to new fields', async ({
  app,
  page,
}) => {
  await enter(page, app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Модель', { exact: true }).click()
  await box.getByLabel('Модель потока').selectOption('ollama:local')
  await box.getByRole('button', { name: 'За горизонтом' }).click()
  const field = box.locator('.art-index span')
  await expect(field).toHaveText('Палинология')
  await box.getByLabel('Следующая карточка').click()
  await expect(field).toHaveText('Дендрохронология')
  await expect(box.getByLabel('Следующий вопрос')).toHaveValue('Как изучают годичные кольца?')
  await box.getByRole('button', { name: 'Углубиться' }).click()
  await expect(box.locator('.art-question')).toHaveText('Как изучают годичные кольца?')
  await expect(box.getByLabel('Своя тема')).toHaveValue('Дендрохронология')
  const question = box.getByLabel('Следующий вопрос')
  await question.fill('Чем отличаются годичные кольца')
  await expect(box.getByLabel('Продолжить', { exact: true })).toBeVisible()
  await question.press('Enter')
  await expect(box.locator('.art-question')).toHaveText('Чем отличаются годичные кольца?')
  const last = JSON.parse(app.calls.at(-1)!.request)
  expect(last['карточка для уточнения']).toContain('Рисунок колец')
  expect(last.тема).toBe('Дендрохронология')
  await box.getByRole('button', { name: 'К открытиям' }).click()
  await expect(field).toHaveText('Сфрагистика')
  await expect(box.getByRole('textbox', { name: 'Своя тема' })).toHaveCount(0)
  await expect(box.getByRole('button', { name: 'Начать' })).toHaveCount(0)
  await box.locator('summary').filter({ hasText: 'Пропускать темы' }).click()
  await box.getByLabel('Знакомые темы').fill('Бег, Музыка')
  await box.getByRole('button', { name: 'Применить' }).click()
  await expect(field).toHaveText('Дипломатика')
  const fresh = JSON.parse(app.calls.at(-1)!.request)
  expect(fresh['знакомые темы']).toEqual(['Бег', 'Музыка'])
  expect(fresh['пропусти уже показанные области']).toEqual(['Сфрагистика', 'Дендрохронология', 'Палинология'])
  expect(fresh['вопрос читателя']).toBeUndefined()
  expect(fresh['карточка для уточнения']).toBeUndefined()
  expect(app.calls.at(-1)!.model).toBe('ollama:local')
  expect(app.count()).toBe(0)
})

test('Art discovery on mobile can start a chat draft from just the selected trail', async ({ page, app }) => {
  await enter(page, app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Модель', { exact: true }).click()
  await box.getByRole('button', { name: 'За горизонтом' }).click()
  await expect(box.locator('.art-index span')).toHaveText('Палинология')
  const other = await box.locator('h3').innerText()
  await box.getByLabel('Следующая карточка').click()
  await expect(box.locator('.art-index span')).toHaveText('Дендрохронология')
  const title = await box.locator('h3').innerText()
  await page.setViewportSize({ width: 360, height: 720 })
  await box.getByRole('button', { name: 'Углубиться' }).click()
  await expect(box.locator('.art-question')).toBeVisible()
  expect(await box.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await box.getByRole('button', { name: 'Обсудить' }).click()
  const draft = await page.locator('#input').inputValue()
  expect(draft).toContain(title)
  expect(draft).toContain('Годичные кольца')
  expect(draft).not.toContain(other)
  expect(app.count()).toBe(0)
})

test('Art memory auto choice reuses the loaded model and continues the topic without touching chat', async ({
  page,
  app,
}) => {
  app.resident('local')
  const controls: string[] = []
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname
    if (['/load', '/start', '/release'].includes(path)) controls.push(path)
  })
  await enter(page, app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Модель', { exact: true }).click()
  const picker = box.getByLabel('Модель потока')
  await expect(picker.locator('option[value="ollama:local"]')).toContainText('в памяти')
  await box.getByLabel('Своя тема').fill('Лес')
  await box.getByText('Начать', { exact: true }).click()
  const auto = box.getByRole('button', { name: /Автовыбор.*local/ })
  await expect(auto).toBeVisible()
  expect(app.calls).toHaveLength(0)
  await auto.click()
  await expect(picker).toHaveValue('ollama:local')
  await expect(box.locator('.art-index span')).toHaveText('Лес')
  await expect(box.locator('.art-source')).toContainText('ollama:local')
  expect(app.calls.every((c) => c.model === 'ollama:local')).toBe(true)
  expect(controls).toEqual([])
  await page.keyboard.press('Escape')
  await expect(page.locator('#model')).toHaveValue('ollama:fixture')
})

test('Art memory choice distinguishes resident IDs and ignores launchers and unrelated processes', async ({
  page,
  app,
}) => {
  const models = [{ id: 'ollama:fixture', name: 'Idle' }, { id: 'ollama:local', name: 'Warm' }, ready, gguf]
  await page.route('**/catalog', (route) =>
    route.fulfill({ json: { turnProtocol: 1, models, guest: false, artStream: true } }),
  )
  const rows = [
    { id: 'llama', modelId: ready.id },
    { id: 'process:other' },
    { id: 'ollama:local' },
    { id: gguf.id },
  ]
  await page.route('**/memory', (route) => route.fulfill({ json: { rows } }))
  await page.route('**/art/stream', (route) =>
    route.request().postDataJSON().action === 'generate'
      ? route.fulfill({ status: 412, json: { error: 'Другая модель в памяти' } })
      : route.continue(),
  )
  await page.goto(app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Модель', { exact: true }).click()
  const options = box.locator('.resident-choice button')
  await expect(options).toHaveText(['Выбрать · Warm', 'Выбрать · ' + ready.name])
  await expect(box.getByLabel('Модель потока').locator('option[value="' + ready.id + '"]')).toContainText(
    'в памяти',
  )
  await expect(box.getByLabel('Модель потока')).toHaveValue('ollama:fixture')
})

test('Art memory auto choice rechecks the exact model and never wakes an expired one', async ({
  page,
  app,
}) => {
  let rows = [{ id: 'ollama:local' }]
  await page.route('**/memory', (route) => route.fulfill({ json: { rows } }))
  const attempts: string[] = []
  await page.route('**/art/stream', (route) => {
    const data = route.request().postDataJSON()
    if (data.action !== 'generate') return route.continue()
    attempts.push(data.request.model)
    return route.fulfill({ status: 412, json: { error: 'Другая модель в памяти' } })
  })
  await enter(page, app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Модель', { exact: true }).click()
  const auto = box.getByRole('button', { name: /Автовыбор.*local/ })
  await expect(auto).toBeVisible()
  rows = []
  await auto.click()
  await expect(box.getByText('Список моделей изменился. Обновите его.')).toBeVisible()
  expect(attempts).toEqual(['ollama:fixture'])
  await expect(box.getByLabel('Модель потока')).toHaveValue('ollama:fixture')
})

test('Art picker waits for a verified GGUF startup and never sends the file id', async ({ app, page }) => {
  await modelCatalog(page)
  let resume!: () => void
  const gate = new Promise<void>((done) => {
    resume = done
  })
  await page.route('**/load', async (route) => {
    await gate
    await route.fulfill({ json: { model: ready } })
  })
  const models: string[] = []
  await page.route('**/art/stream', async (route) => {
    const data = route.request().postDataJSON()
    if (data.action !== 'generate') return route.continue()
    models.push(data.request.model)
    return route.fulfill({ status: 412, json: { error: 'Другая модель в памяти' } })
  })
  await page.goto(app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Модель', { exact: true }).click()
  const picker = box.getByLabel('Модель потока')
  await expect(box.getByText('Модели в памяти', { exact: true })).toBeVisible()
  await picker.selectOption(gguf.id)
  await expect(picker).toBeDisabled()
  await expect(box.getByText('Начать')).toBeDisabled()
  await expect(box.locator('.art-controls [role=status]')).toHaveText('Загрузка…')
  resume()
  await expect(picker).toHaveValue(ready.id)
  await expect.poll(() => models).toEqual(['ollama:local', ready.id])
  await page.keyboard.press('Escape')
  await expect(page.locator('#model')).toHaveValue('ollama:local')
})

test('Art model picker keeps the topic and replaces only the unshown card', async ({ app, page }) => {
  await enter(page, app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Модель', { exact: true }).click()
  const picker = box.getByLabel('Модель потока')
  await expect(picker).toHaveValue('ollama:fixture')
  await box.getByLabel('Своя тема').fill('Лес')
  await picker.selectOption('ollama:local')
  await box.getByText('Начать').click()
  const calls = () => app.calls.filter((call) => JSON.parse(call.request).тема === 'Лес')
  await expect(box.locator('.art-source')).toContainText('ollama:local')
  await expect.poll(() => calls().map((call) => call.model)).toEqual(['ollama:local', 'ollama:local'])
  const first = await box.locator('h3').innerText()
  await picker.selectOption('ollama:fixture')
  await expect.poll(() => calls().at(-1)?.model).toBe('ollama:fixture')
  await expect(box.locator('h3')).toHaveText(first)
  await box.getByLabel('Следующая карточка').click()
  await expect(box.locator('.art-source')).toContainText('ollama:fixture')
  await expect(box.locator('.art-question')).toHaveText('Что такое заболонь?')
  await box.getByLabel('Предыдущая карточка').click()
  await expect(box.locator('.art-source')).toContainText('ollama:local')
  await expect(box.locator('h3')).toHaveText(first)
  await picker.selectOption('ollama:local')
  await page.keyboard.press('Escape')
  await expect(page.locator('#model')).toHaveValue('ollama:fixture')
  await page.click('#openArtStream')
  await box.getByText('Модель', { exact: true }).click()
  await expect(picker).toHaveValue('ollama:local')
  await page.setViewportSize({ width: 360, height: 720 })
  await expect(picker).toBeInViewport()
  expect(await box.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
})

test('Art stream uses selected model and only records displayed subject cards', async ({ app, page }) => {
  const recorded: string[] = []
  page.on('request', (req) => {
    if (new URL(req.url()).pathname !== '/art/stream') return
    const data = req.postDataJSON()
    if (data.action === 'record') recorded.push(data.card.topic)
  })
  await enter(page, app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Модель', { exact: true }).click()
  await expect(box.locator('h3')).toContainText('Годичные кольца')
  await expect(box.locator('.art-source')).toContainText('без проверки')
  await box.getByLabel('Своя тема').fill('Лес')
  await box.getByText('Начать').click()
  await expect(box.locator('.art-index span')).toHaveText('Лес')
  await expect.poll(() => recorded).toEqual(['Лес'])
  await expect
    .poll(() => app.calls.filter((call) => JSON.parse(call.request).тема === 'Лес').length)
    .toBeGreaterThanOrEqual(2)
  await page.keyboard.press('Escape')
  await expect(box).toHaveCount(0)
  expect(recorded).toEqual(['Лес'])
  const followup = JSON.parse(app.calls.at(-1)!.request)
  expect(followup['вопрос читателя']).toBe('Что такое заболонь?')
  expect(followup.ракурс).toBeUndefined()
  await page.click('#openArtStream')
  await box.getByText('Модель', { exact: true }).click()
  await box.getByLabel('Своя тема').fill('Море')
  await box.getByText('Начать').click()
  await expect(box.locator('.art-index span')).toHaveText('Море')
  await box.getByLabel('Следующая карточка').click()
  await expect(box.locator('.art-question')).toHaveText('Что такое заболонь?')
  expect(app.calls.every((call) => call.model === 'ollama:fixture')).toBe(true)
  expect(app.count()).toBe(0)
})

// Previously bundled casts must still work when opened from local scene files.
async function importDialogueScene(box: Locator, file: 'courtyard' | 'expedition' | 'train') {
  const path = '../../kepos-core/scenes/' + file + '.json'
  const scene = JSON.parse(readFileSync(path, 'utf8'))
  await box.locator('input[type=file]').setInputFiles(path)
  await expect(box.locator('fieldset').first().getByLabel('Имя')).toHaveValue(scene.participants[0].name)
}

test('Art dialogue keeps a blank scene draft across cast sizes and presets and starts the custom cast', async ({
  app,
  page,
}) => {
  await enter(page, app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Диалог', { exact: true }).click()
  const blank = box.getByRole('button', { name: 'Пустая сцена', exact: true })
  await blank.click()
  const size = box.getByRole('group', { name: 'Количество собеседников' })
  const count = (name: string) => size.getByRole('button', { name, exact: true })
  const people = box.locator('fieldset')
  const topic = box.getByLabel('Своя тема')
  const start = box.locator('.scene-run')
  await expect(count('2')).toHaveAttribute('aria-pressed', 'true')
  await expect(people).toHaveCount(2)
  await expect(topic).toHaveValue('')
  await expect(people.first().getByLabel('Имя')).toHaveValue('')
  await expect(people.first().getByLabel('Роль и характер')).toHaveValue('')
  await expect(start).toBeDisabled()

  const subject = 'Как измерить расстояние до звезды?'
  const cast = [
    { имя: 'Мая', роль: 'Астроном, объясняет на примерах' },
    { имя: 'Лев', роль: 'Инженер, проверяет приборы' },
    { имя: 'Ольга', роль: 'Учитель, ищет простую аналогию' },
    { имя: 'Семён', роль: 'Студент, задаёт вопросы' },
  ]
  await topic.fill(subject)
  await count('4').click()
  for (const [index, person] of cast.entries()) {
    await people.nth(index).getByLabel('Имя').fill(person.имя)
    await people.nth(index).getByLabel('Роль и характер').fill(person.роль)
  }
  await count('2').click()
  await expect(people).toHaveCount(2)
  await count('4').click()
  await expect(people.last().getByLabel('Имя')).toHaveValue(cast[3].имя)
  await box.getByRole('button', { name: 'Космология', exact: true }).click()
  await blank.click()
  await expect(topic).toHaveValue(subject)
  await expect(people).toHaveCount(4)
  expect(app.calls).toHaveLength(0)
  await start.click()
  await expect(box.getByRole('log', { name: 'Ход беседы' }).locator('.dialogue-by b')).toHaveText([
    cast[0].имя,
  ])
  await box.getByRole('button', { name: 'Пауза', exact: true }).click()
  expect(JSON.parse(app.calls[0].request)).toMatchObject({
    тема: subject,
    говоришь: cast[0].имя,
    участники: cast,
  })
})

test('Art dialogue previews two distinct questions per discipline without starting the model', async ({
  app,
  page,
}) => {
  await enter(page, app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Диалог', { exact: true }).click()
  const topic = box.getByLabel('Своя тема')
  const setting = box.getByLabel('Обстановка')
  const alternate = box.getByRole('button', { name: /Другой вопрос/ })
  const preset = (name: string) => box.getByRole('button', { name, exact: true })
  const cast = () =>
    box.locator('fieldset input').evaluateAll((fields) => fields.map((f) => (f as HTMLInputElement).value))
  const questions = new Set<string>()
  await expect(preset('Космология')).toHaveAttribute('aria-pressed', 'true')
  await page.setViewportSize({ width: 320, height: 740 })
  for (const name of [
    'Космология',
    'Искусство',
    'Наука',
    'Философия',
    'Математика',
    'Программирование',
    'Физика',
  ]) {
    await preset(name).click()
    const first = await topic.inputValue()
    const firstSetting = await setting.inputValue()
    const firstCast = await cast()
    await expect(box.locator('.scene-run')).toBeEnabled()
    await alternate.click()
    await expect(preset(name)).toHaveAttribute('aria-pressed', 'true')
    await expect(setting).not.toHaveValue(firstSetting)
    expect(await setting.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true)
    expect(await cast()).not.toEqual(firstCast)
    await expect(box.locator('.scene-run')).toBeEnabled()
    for (const question of [first, await topic.inputValue()]) {
      expect(question.trim()).not.toBe('')
      expect(questions.has(question)).toBe(false)
      questions.add(question)
    }
  }
  await topic.fill('Как проверить такое предположение?')
  await preset('Наука').click()
  await expect(topic).toHaveValue('Как проверить такое предположение?')
  await preset('Вопрос сцены').click()
  expect(questions.has(await topic.inputValue())).toBe(true)
  await topic.fill('Как проверить такое предположение?')
  expect(app.calls).toHaveLength(0)
  await box.locator('.scene-run').click()
  await expect(box.getByRole('log').getByRole('article')).toHaveCount(1)
  await box.getByRole('button', { name: 'Пауза', exact: true }).click()
  expect(JSON.parse(app.calls[0].request)).toMatchObject({
    тема: 'Как проверить такое предположение?',
    говоришь: 'Лина',
    обстановка: expect.stringContaining('теплиц'),
  })
})

test('Art dialogue follows one speaker at a time and lets a listener be inspected independently', async ({
  app,
  page,
}) => {
  await page.setViewportSize({ width: 1180, height: 720 })
  await enter(page, app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Диалог', { exact: true }).click()
  await box.getByRole('button', { name: /Размышления/ }).click()
  const first = app.pauseDialogue()
  await box.locator('.scene-run').click()
  const rail = box.locator('.dialogue-rail')
  const log = box.getByRole('log')
  const active = rail.locator('[data-active=true]')
  const lead = rail.locator('[data-lead=true]')
  const next = rail.locator('[data-next=true]')
  const step = box.getByLabel('Следующая реплика')
  await expect(active).toHaveCount(1)
  await expect(lead.locator('.dialogue-portrait strong')).toHaveText('Мира')
  await expect(next.locator('.dialogue-portrait strong')).toHaveText('Ян')
  await expect(step).toBeDisabled()
  const left = (await rail.boundingBox())!
  expect(left.x + left.width).toBeLessThan((await log.boundingBox())!.x)
  const large = (await lead.locator('canvas').boundingBox())!
  expect(large.width).toBeGreaterThan(2 * (await next.locator('canvas').boundingBox())!.width)
  await lead.locator('button.dialogue-portrait').click()
  await expect(lead.locator('.dialogue-excerpt')).toHaveText('Тестовый фрагмент модели')
  await page.setViewportSize({ width: 935, height: 625 })
  expect(
    await lead
      .locator('.dialogue-portrait strong')
      .evaluate((name) => name.clientHeight >= name.scrollHeight),
  ).toBe(true)
  first.release()
  await expect(log.getByRole('article')).toHaveCount(1)
  await box.getByRole('button', { name: 'Пауза', exact: true }).click()
  await expect(active).toHaveCount(0)
  await expect(lead.locator('.dialogue-state')).toContainText('Последняя реплика')
  const second = app.pauseDialogue()
  await step.click()
  await expect(active).toHaveCount(1)
  await expect(lead.locator('.dialogue-portrait strong')).toHaveText('Ян')
  await expect(lead.locator('.dialogue-excerpt')).toBeVisible()
  await next.locator('.dialogue-portrait').click()
  await expect(next.locator('.dialogue-trace')).toBeVisible()
  await expect(lead.locator('.dialogue-trace')).toBeHidden()
  await expect(active.locator('.dialogue-portrait strong')).toHaveText('Ян')
  await page.setViewportSize({ width: 320, height: 740 })
  const strip = (await rail.boundingBox())!
  expect(strip.y + strip.height).toBeLessThanOrEqual((await log.boundingBox())!.y)
  await expect(next.locator('.dialogue-trace')).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Escape')
  await box.locator('.art-type').click()
  await expect(rail.locator('canvas')).toHaveCount(0)
  await expect(rail.locator('.dialogue-portrait')).toHaveCount(3)
  expect(await box.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
  second.release()
  await expect(log.locator('.dialogue-by b')).toHaveText(['Мира', 'Ян'])
  expect(app.calls).toHaveLength(2)
})

test('Art dialogue shows live thinking, cancels and resumes a phone intervention without leaking the preview', async ({
  app,
  page,
}) => {
  await enter(page, app.url)
  await page.setViewportSize({ width: 375, height: 812 })
  const requests: string[] = []
  page.on('request', (req) => {
    if (new URL(req.url()).pathname === '/art/stream') requests.push(req.postData()!)
  })
  await page.click('#showHistory')
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Диалог', { exact: true }).click()
  await box.getByText('Ада и Лев').click()
  await expect(box.getByLabel('Своя тема')).toHaveValue('')
  expect(app.calls).toHaveLength(0)
  await box.getByLabel('Своя тема').fill('Лес')
  await box.getByText('Начать').click()
  const log = box.getByRole('log', { name: 'Ход беседы' })
  const lines = log.getByRole('article')
  const speakers = log.locator('.dialogue-by b')
  const step = box.getByRole('button', { name: 'Следующая реплика' })
  const pause = box.getByRole('button', { name: 'Пауза', exact: true })
  const resume = box.getByRole('button', { name: 'Продолжить', exact: true })
  await expect(speakers).toHaveText(['Ада'])
  await pause.click()
  await expect(lines.first()).toContainText('растёт лес')
  expect(app.calls).toHaveLength(1)
  await box.locator('.art-think').click()
  const pending = app.pauseDialogue()
  const input = box.getByLabel('Ваша реплика')
  await input.fill('А что насчёт гор?')
  await input.press('Enter')
  const active = box.locator('.dialogue-person[data-active=true]')
  await expect(active.locator('.dialogue-portrait strong')).toHaveText('Лев')
  await expect(active.locator('.dialogue-state')).toContainText('Думает')
  await expect(step).toBeDisabled()
  await active.locator('.dialogue-portrait').click()
  await expect(active.locator('.dialogue-excerpt')).toHaveText('Тестовый фрагмент модели')
  await expect(log.locator('.dialogue-cue')).toContainText('насчёт гор')
  await expect(log).not.toContainText('Тестовый фрагмент')
  await expect(lines).toHaveCount(1)
  await pause.click()
  await expect.poll(() => pending.aborted).toBe(true)
  await expect(active).toHaveCount(0)
  await expect(box.locator('.dialogue-excerpt:visible')).not.toContainText('Тестовый фрагмент')
  await expect(resume).toBeVisible()
  await step.click()
  await expect(speakers).toHaveText(['Ада', 'Лев'])
  await expect(log.locator('.dialogue-cue')).toHaveCount(1)
  await expect(lines.last()).toContainText('горах')
  await expect(box.locator('.dialogue-excerpt:visible')).toContainText('Тестовый фрагмент модели')
  await expect(resume).toBeVisible()
  const turns = app.calls.slice(1).map((call) => JSON.parse(call.request))
  expect(turns).toHaveLength(2)
  for (const turn of turns)
    expect(turn).toMatchObject({
      говоришь: 'Лев',
      слушатель: 'А что насчёт гор?',
      разговор: [{ кто: 'Ада', реплика: 'Можно ли услышать, как растёт лес?' }],
    })
  await page.keyboard.press('Escape')
  await lines.last().getByRole('button', { name: 'Сохранить' }).click()
  await expect(lines.last().getByRole('button', { name: 'В избранном' })).toBeVisible()
  expect(await box.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
  await step.click()
  await expect(speakers).toHaveText(['Ада', 'Лев', 'Ада'])
  await expect(resume).toBeVisible()
  const latest = JSON.parse(app.calls.at(-1)!.request)
  expect(latest.слушатель).toBeNull()
  expect(latest.разговор.at(-1)).toMatchObject({
    кто: 'Лев',
    реплика: 'Попробуем проверить эту догадку на горах.',
  })
  expect(requests.join('')).not.toContain('Тестовый фрагмент')
  expect(requests.map((r) => JSON.parse(r).action)).not.toContain('record')
  expect(app.count()).toBe(0)
})

test('Art dialogue keeps the fourth participant and trace visible and resumes after discussing a reply', async ({
  app,
  page,
}) => {
  await page.setViewportSize({ width: 1180, height: 720 })
  await enter(page, app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Диалог', { exact: true }).click()
  await importDialogueScene(box, 'expedition')
  await box.getByLabel('Своя тема').fill('Что отправить последним рейсом?')
  await box.getByRole('button', { name: /Размышления/ }).click()
  expect(app.calls).toHaveLength(0)
  await box.locator('.scene-run').click()
  const lines = box.getByRole('article')
  await expect(lines).toHaveCount(1)
  expect(app.calls[0].limit).toBe(1024)
  await box.getByRole('button', { name: 'Пауза', exact: true }).click()
  for (let n = 2; n <= 4; n++) {
    await box.getByLabel('Следующая реплика').click()
    await expect(lines).toHaveCount(n)
  }
  const last = box.locator('.dialogue-person').filter({ hasText: 'Ева' })
  await last.locator('.dialogue-portrait').click()
  await expect(last.locator('.dialogue-excerpt')).toBeInViewport({ ratio: 1 })
  await expect(last.locator('.dialogue-reactor')).toBeInViewport({ ratio: 1 })
  await expect(last.locator('.dialogue-excerpt')).toHaveText('Тестовый фрагмент модели')
  await box.getByLabel('Ваша реплика').fill('Можно ещё вопрос?')
  await lines.first().getByRole('button', { name: 'Обсудить' }).click()
  await expect(page.locator('#input')).toHaveValue(/Обсудим вариант номер 1/)
  await page.click('#openArtStream')
  await expect(box.getByLabel('Ваша реплика')).toHaveValue('Можно ещё вопрос?')
  await expect(lines).toHaveCount(4)
  await expect(box.getByRole('button', { name: 'Продолжить', exact: true })).toBeVisible()
  await expect(box.locator('.dialogue-room')).not.toContainText('Тестовый фрагмент')
  expect(app.calls).toHaveLength(4)
})

test('Art dialogue uses an ordered cast, separates goals, and preserves transcript reading position', async ({
  page,
  app,
}) => {
  await enter(page, app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Диалог', { exact: true }).click()
  await importDialogueScene(box, 'courtyard')
  await box.getByLabel('Своя тема').fill('Что делать с мастерской в подвале?')
  const people = box.locator('fieldset')
  await expect(people).toHaveCount(3)
  await people.nth(1).getByLabel('Имя').fill('зОя ')
  await expect(box.locator('.scene-run')).toBeDisabled()
  await expect(box.getByRole('status')).toContainText('разные имена')
  await people.nth(1).getByLabel('Имя').fill('Вадим')
  await people.nth(1).getByLabel('Личная цель').fill('Найти деньги на крышу')
  await people.nth(1).getByLabel('Поднять выше').click()
  await box.getByText('Добавить собеседника', { exact: false }).click()
  await expect(people).toHaveCount(4)
  await expect(box.locator('.scene-run')).toBeDisabled()
  await people.last().getByLabel('Убрать собеседника').click()
  await box.getByLabel('Обстановка').fill('Двор во время дождя')
  expect(app.calls).toHaveLength(0)
  await box.locator('.scene-run').click()
  const log = box.getByRole('log', { name: 'Ход беседы' })
  const speakers = log.locator('.dialogue-by b')
  const step = box.getByRole('button', { name: 'Следующая реплика' })
  const pause = box.getByRole('button', { name: 'Пауза', exact: true })
  await expect(speakers).toHaveText(['Вадим'])
  await pause.click()
  await expect(box.locator('.dialogue-reactor')).toHaveCount(3)
  await box.getByLabel('Только текст').click()
  await expect(box.locator('.dialogue-reactor')).toHaveCount(0)
  await box.getByLabel('Только текст').click()
  const first = JSON.parse(app.calls[0].request)
  expect(first.участники.map((p: { имя: string }) => p.имя)).toEqual(['Вадим', 'Зоя', 'Нина'])
  expect(first.обстановка).toBe('Двор во время дождя')
  expect(first.цель).toBe('Найти деньги на крышу')
  expect(app.calls[0].request).not.toContain('Договориться о тишине')
  for (const name of ['Зоя', 'Нина', 'Вадим', 'Зоя']) {
    await step.click()
    await expect(speakers.last()).toHaveText(name)
  }
  await page.setViewportSize({ width: 1340, height: 560 })
  await box.getByLabel('Ваша реплика').fill('Идёт ливень!')
  await box.getByRole('button', { name: 'Вмешаться' }).click()
  const order = ['Вадим', 'Зоя', 'Нина', 'Вадим', 'Зоя', 'Нина']
  await expect(speakers).toHaveText(order)
  await pause.click()
  const cue = app.calls.map((c) => JSON.parse(c.request)).find((q) => q.слушатель)
  expect(cue.разговор.map((p: { кто: string }) => p.кто)).toEqual(['Зоя', 'Нина', 'Вадим', 'Зоя'])
  await expect(log.locator('.dialogue-cue')).toContainText('Идёт ливень!')
  await expect(speakers.last()).toBeInViewport()
  await log.evaluate((node) => {
    node.scrollTop = 0
  })
  const jump = box.getByRole('button', { name: /К последней реплике/ })
  await expect(jump).toBeVisible()
  await step.click()
  await expect(speakers).toHaveText([...order, 'Вадим'])
  await expect(box.getByRole('button', { name: 'Продолжить', exact: true })).toBeVisible()
  expect(await log.evaluate((node) => node.scrollTop)).toBe(0)
  await jump.click()
  await expect(jump).toHaveCount(0)
  await expect(speakers.last()).toBeInViewport()
  const count = app.calls.length
  await box.getByText('Настроить сцену').click()
  await people.first().getByLabel('Имя').fill('Ян')
  await page.keyboard.press('Escape')
  await expect(speakers).toHaveText([...order, 'Вадим'])
  await box.getByText('Настроить сцену').click()
  await expect(people.first().getByLabel('Имя')).toHaveValue('Вадим')
  expect(app.calls).toHaveLength(count)
  await importDialogueScene(box, 'expedition')
  await box.getByLabel('Своя тема').fill('Что отправить последним рейсом?')
  await box.getByText('Начать заново').click()
  await expect(speakers).toHaveText(['Лика'])
  expect(JSON.parse(app.calls[count].request).разговор).toEqual([])
  expect(app.count()).toBe(0)
})

test('Art dialogue on a phone exchanges only scene data with the terminal, never auto-starts imports', async ({
  app,
  page,
}) => {
  await enter(page, app.url)
  await page.setViewportSize({ width: 360, height: 740 })
  await page.click('#showHistory')
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Диалог', { exact: true }).click()
  await importDialogueScene(box, 'expedition')
  await expect(box.getByLabel('Своя тема')).toHaveValue('')
  await box.getByLabel('Своя тема').fill('Что отправить последним рейсом?')
  const download = page.waitForEvent('download')
  await box.getByText('Скачать сцену').click()
  const buffer = readFileSync(await (await download).path())
  const scene = JSON.parse(buffer.toString())
  expect(Object.keys(scene).sort()).toEqual(['participants', 'setting'])
  expect(scene.participants).toHaveLength(4)
  await importDialogueScene(box, 'train')
  await box.getByLabel('Своя тема').fill('Можно ли вернуться домой?')
  const input = box.locator('input[type=file]')
  const file = { name: 'scene.json', mimeType: 'application/json', buffer }
  await input.setInputFiles({ ...file, buffer: Buffer.from(JSON.stringify({ ...scene, model: 'foreign' })) })
  await expect(box.getByRole('alert')).toContainText('Не удалось')
  await expect(box.locator('fieldset')).toHaveCount(2)
  await input.setInputFiles(file)
  await expect(box.locator('fieldset')).toHaveCount(4)
  await expect(box.getByLabel('Своя тема')).toHaveValue('Можно ли вернуться домой?')
  expect(app.calls).toHaveLength(0)
  expect(await box.locator('.scene-panes').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
  await box.locator('.scene-run').click()
  const speakers = box.getByRole('log').locator('.dialogue-by b')
  await expect(speakers).toHaveText(['Лика'])
  await expect(box.locator('.dialogue-person')).toHaveCount(4)
  await box.getByText('Настроить сцену').click()
  await box.getByText('Вернуться', { exact: true }).click()
  await expect(speakers).toHaveText(['Лика'])
  expect(await box.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
})

test('Art dialogue archive restores the cast and listener after reload, exports and removes the transcript', async ({
  app,
  page,
}) => {
  await enter(page, app.url)
  const box = page.locator('#artStream')
  const dialogue = box.getByText('Диалог', { exact: true })
  const history = box.getByRole('button', { name: 'История диалогов' })
  const library = box.getByRole('region', { name: 'История диалогов' })
  const log = box.getByRole('log', { name: 'Ход беседы' })
  const speakers = log.locator('.dialogue-by b')
  const pause = box.getByRole('button', { name: 'Пауза', exact: true })
  const topic = 'Судьба мастерской'
  const cue = 'Куда перенести станки?'
  const role = 'Архитектор'
  const goal = 'Устроить библиотеку'
  await page.click('#openArtStream')
  await dialogue.click()
  await importDialogueScene(box, 'courtyard')
  await expect(box.getByRole('button', { name: 'Сохранять диалог' })).toHaveAttribute('aria-pressed', 'true')
  await box.getByLabel('Своя тема').fill(topic)
  const third = box.locator('fieldset').nth(2)
  await third.getByLabel('Роль и характер').fill(role)
  await third.getByLabel('Личная цель').fill(goal)
  await third.getByLabel('Манера речи').selectOption('expressive')
  await box.getByRole('button', { name: /Размышления/ }).click()
  await box.locator('.scene-run').click()
  await expect(speakers).toHaveText(['Зоя'])
  await pause.click()
  await box.getByLabel('Ваша реплика').fill(cue)
  await box.getByRole('button', { name: 'Вмешаться' }).click()
  await expect(speakers).toHaveText(['Зоя', 'Тимур'])
  await pause.click()
  await box.getByRole('button', { name: 'Закрыть', exact: true }).click()
  await expect(box).toHaveCount(0)
  await page.reload()
  await page.click('#openArtStream')
  await dialogue.click()
  await history.click()
  const entry = library.getByRole('article').filter({ hasText: topic })
  await expect(entry).toContainText('Реплик · 2')
  await entry.getByText(topic, { exact: true }).click()
  await expect(speakers).toHaveText(['Зоя', 'Тимур'])
  await expect(log.locator('.dialogue-cue')).toContainText(cue)
  await expect(box.getByRole('button', { name: 'Продолжить', exact: true })).toBeVisible()
  expect(app.calls).toHaveLength(2)
  await box.getByLabel('Следующая реплика').click()
  await expect(speakers).toHaveText(['Зоя', 'Тимур', 'Нина'])
  expect(JSON.parse(app.calls[2].request)).toMatchObject({
    говоришь: 'Нина',
    цель: goal,
    слушатель: null,
    разговор: [{ кто: 'Зоя' }, { кто: 'Тимур', слушатель: cue }],
  })

  async function download(format: string) {
    const file = page.waitForEvent('download')
    await box.getByRole('button', { name: 'Скачать ' + format }).click()
    const text = readFileSync(await (await file).path(), 'utf8')
    expect(text).not.toMatch(/Тестовый фрагмент модели|preview|archiveId/)
    return text
  }
  await box.getByRole('button', { name: 'Экспорт' }).click()
  const doc = JSON.parse(await download('JSON'))
  expect(doc).toMatchObject({
    format: 'kepos.dialogue',
    version: 1,
    topic,
    count: 3,
    turns: [
      { number: 1, thinking: true, model: 'ollama:fixture', policy: expect.stringMatching(/^scene-v\d+$/) },
      { number: 2, cue, card: { title: 'Тимур' } },
      { number: 3, card: { title: 'Нина' } },
    ],
  })
  expect(doc.scene.participants[2]).toEqual({ name: 'Нина', role, goal, style: 'expressive' })
  expect(doc.turns[2].delivery.style).toBe('expressive')
  expect(doc.turns[2].policy).toBe('scene-v4')
  await history.click()
  await expect(entry).toContainText('Реплик · 3')
  const markdown = await download('Markdown')
  for (const value of [topic, role, goal, cue, doc.turns[2].card.body, doc.turns[2].policy])
    expect(markdown).toContain(value)
  const remove = entry.getByRole('button', { name: 'Удалить', exact: true })
  await remove.click()
  await entry.getByRole('button', { name: 'Отмена' }).click()
  await remove.click()
  await entry.getByRole('button', { name: 'Удалить навсегда' }).click()
  await expect(library.getByRole('status')).toHaveText('Диалогов пока нет.')
  expect(app.calls).toHaveLength(3)
  expect(app.count()).toBe(0)
})

test('Art dialogue with saving disabled generates a reply without creating an archive or a chat', async ({
  app,
  page,
}) => {
  await enter(page, app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Диалог', { exact: true }).click()
  await box.getByText('Ада и Лев').click()
  const save = box.getByRole('button', { name: 'Сохранять диалог' })
  await save.click()
  await expect(save).toHaveAttribute('aria-pressed', 'false')
  await box.getByLabel('Своя тема').fill('Лес')
  const request = page.waitForRequest(
    (req) => req.url().endsWith('/art/stream') && req.postDataJSON().action === 'generate',
  )
  await box.locator('.scene-run').click()
  await expect(box.getByRole('log').getByRole('article')).toHaveCount(1)
  await box.getByRole('button', { name: 'Пауза', exact: true }).click()
  expect((await request).postDataJSON().request.dialogue).not.toHaveProperty('archiveId')
  await box.getByRole('button', { name: 'История диалогов' }).click()
  await expect(box.getByText('Диалогов пока нет.')).toBeVisible()
  expect(app.calls).toHaveLength(1)
  expect(app.count()).toBe(0)
})

test('Art expands a long discovery, follows typing, yields to scrolling and restores ASCII', async ({
  app,
  page,
}) => {
  const title = 'Бусинки-трекеры для отслеживания песчаных баров в реках'
  const body =
    'Фронтальные и боковые отложения песков перемещаются по дну реки со скоростью от нескольких метров до сотен метров в год — слишком медленно, чтобы заметить это, глядя на воду. Гидрологи спускают по руслу светящиеся бусины или помечают крупные камни и отслеживают их перемещение по снимкам. Так строят карту «движущегося дна» — трёхмерную поверхность, которая ползёт под водой, меняя форму баров и русла. Эти данные нужны судоходным службам: глубины, измеренные год назад, могут уже не совпадать с реальностью.'
  await page.route('**/art/stream', (route) => {
    const data = route.request().postDataJSON()
    if (!data.request?.discovery) return route.continue()
    const first = data.request.index === 0
    return route.fulfill({
      json: {
        card: {
          title: first ? title : 'Годичные кольца',
          topic: first ? 'Гидрология движущегося дна' : 'Дендрохронология',
          body: first ? body : 'На срезе видны слои древесины.',
          source: 'Локальная модель · без проверки',
          accent: 4,
          durationSecs: 20,
        },
        trail: {
          question: first
            ? 'Как бусины-трекеры помогают картировать бары на конкретном участке реки?'
            : 'Как по кольцам восстанавливают скорость роста?',
        },
      },
    })
  })
  await enter(page, app.url)
  await page.clock.install()
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Модель', { exact: true }).click()
  await box.getByRole('button', { name: 'За горизонтом' }).click()
  const stage = box.locator('.art-stage')
  await expect(stage.locator('h3')).toHaveText(title)
  await expect(stage.locator('canvas')).toHaveCount(0)
  await expect(stage.locator('.art-readable')).toHaveText(body)
  await expect(stage.locator('.art-unread')).not.toBeEmpty()
  await page.setViewportSize({ width: 1340, height: 766 })
  await expect.poll(() => stage.evaluate((e) => e.scrollHeight - e.clientHeight)).toBe(0)
  await expect(stage.getByRole('button', { name: 'Обсудить' })).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 1920, height: 1080 })
  await expect.poll(() => stage.evaluate((e) => e.scrollHeight - e.clientHeight)).toBe(0)
  await page.setViewportSize({ width: 840, height: 550 })
  await page.clock.fastForward(14000)
  await expect.poll(() => stage.evaluate((e) => e.scrollTop)).toBeGreaterThan(0)
  await page.clock.fastForward(8000)
  await expect(stage.locator('h3')).toHaveText(title)
  await page.clock.fastForward(11000)
  await expect(stage.getByRole('button', { name: 'Дальше' })).toBeInViewport({ ratio: 1 })
  await stage.dispatchEvent('wheel', { deltaY: -80 })
  await expect(box.getByRole('button', { name: 'Продолжить', exact: true })).toBeVisible()
  await expect(stage.locator('.art-unread')).toBeEmpty()
  await page.keyboard.press('Home')
  await page.clock.fastForward(45000)
  await expect(stage.locator('h3')).toHaveText(title)
  expect(await stage.evaluate((e) => e.scrollTop)).toBe(0)
  await page.keyboard.press('End')
  await expect(stage.getByRole('button', { name: 'Обсудить' })).toBeInViewport()
  await page.setViewportSize({ width: 1340, height: 766 })
  await expect.poll(() => stage.evaluate((e) => e.scrollHeight - e.clientHeight)).toBe(0)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(stage).toHaveAttribute('data-fit', 'compact')
  await expect.poll(() => stage.locator('textarea').evaluate((e) => e.scrollHeight - e.clientHeight)).toBe(0)
  await page.keyboard.press('End')
  await expect(stage.getByRole('button', { name: 'Дальше' })).toBeInViewport({ ratio: 1 })
  expect(await stage.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
  await page.setViewportSize({ width: 1340, height: 766 })
  await box.getByRole('button', { name: 'Дальше' }).click()
  await expect(stage.locator('canvas')).toBeVisible()
  await expect(stage.locator('h3')).toHaveText('Годичные кольца')
  expect(await stage.evaluate((e) => e.scrollTop)).toBe(0)
})

test('Art stream rotates after twenty visible seconds and stops on pause', async ({ app, page }) => {
  await enter(page, app.url)
  await page.clock.install()
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await expect(box.locator('.art-index')).toContainText('001')
  await page.clock.fastForward(21000)
  await expect(box.locator('.art-index')).toContainText('002')
  await page.keyboard.press('Space')
  await page.clock.fastForward(41000)
  await expect(box.locator('.art-index')).toContainText('002')
  await page.keyboard.press('Escape')
  expect(app.calls).toHaveLength(0)
})

test('Art character playground edits a reusable cast, replays offline and stages the same intent', async ({
  app,
  page,
}) => {
  await enter(page, app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Диалог', { exact: true }).click()
  await box.getByRole('button', { name: 'Персонажи' }).click()
  const lab = box.locator('.lab')
  await lab.getByRole('button', { name: 'Шаг' }).click()
  await expect(lab.locator('.lab-log')).toContainText('Поддержать → Лев')
  await lab.getByRole('button', { name: 'Шаг' }).click()
  await expect(lab.locator('.lab-log')).toContainText('Настоять → Мира')
  await lab.getByRole('button', { name: 'Сбросить' }).click()
  await expect(lab.locator('.lab-log')).toBeEmpty()
  await lab.getByRole('button', { name: 'Создать персонажа' }).click()
  await lab.getByLabel('Имя', { exact: true }).fill('Дан')
  await lab.getByLabel('Роль', { exact: true }).fill('Капитан')
  await lab.getByLabel('Личная цель').fill('Вернуть команду')
  await lab.getByLabel('Напор').fill('88')
  await lab.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(lab.locator('.lab-party')).toContainText('Дан')
  await lab.getByRole('button', { name: 'К сценам' }).click()
  await box.getByRole('button', { name: 'Персонажи' }).click()
  await lab.getByRole('button', { name: 'Изменить · Дан' }).click()
  await expect(lab.getByLabel('Напор')).toHaveValue('88')
  await lab.getByLabel('Имя', { exact: true }).fill('Рен')
  await lab.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await lab.getByRole('button', { name: /Рен Капитан/ }).click()
  await lab.getByRole('button', { name: 'Симуляция' }).click()
  await expect(lab.locator('.lab-log')).toContainText('Поддержать → Лев')
  await lab.getByRole('button', { name: 'Пауза' }).click()
  expect(app.calls).toHaveLength(0)
  await lab.getByRole('button', { name: 'Начать диалог' }).click()
  await expect(box.locator('.dialogue-line .lab-intent').first()).toContainText('Поддержать → Лев')
  await expect(box.locator('.dialogue-line').first()).toContainText('Мира')
  await box.getByRole('button', { name: 'Настроить сцену' }).click()
  await box.getByRole('button', { name: 'Персонажи' }).click()
  await expect(lab.locator('.lab-party')).toContainText('Рен')
  const download = page.waitForEvent('download')
  await lab.getByRole('button', { name: 'Сцена JSON' }).click()
  const scene = JSON.parse(readFileSync(await (await download).path(), 'utf8'))
  expect(scene.participants[2].behavior.resolve).toBe(88)
})

test('Art character playground fits a phone and removes a profile only after confirmation', async ({
  app,
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 720 })
  await enter(page, app.url)
  await page.click('#showHistory')
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Диалог', { exact: true }).click()
  await box.getByRole('button', { name: 'Персонажи' }).click()
  const lab = box.locator('.lab')
  await lab.getByRole('button', { name: 'Шаг' }).click()
  expect(await lab.locator('.lab-columns').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await lab.getByRole('button', { name: 'Изменить · Лев' }).click()
  await lab.getByLabel('Имя', { exact: true }).fill('Ян')
  await lab.getByRole('button', { name: 'Сохранить копию' }).click()
  await lab.getByRole('button', { name: 'Изменить · Ян' }).click()
  await lab.getByRole('button', { name: 'Удалить из каталога' }).click()
  await expect(lab.locator('.lab-entry').first()).toContainText('Ян')
  await lab.getByRole('button', { name: 'Подтвердить удаление' }).click()
  await expect(lab.locator('.lab-entry')).toHaveCount(3)
  await expect(lab.getByRole('button', { name: 'Симуляция' })).toBeDisabled()
})

test('Art playground sends model control only for a saved encounter', async ({ app, page }) => {
  await enter(page, app.url)
  await page.click('#openArtStream')
  const box = page.locator('#artStream')
  await box.getByText('Диалог', { exact: true }).click()
  await box.getByRole('button', { name: 'Персонажи' }).click()
  const toggle = box.getByRole('button', { name: 'Решения модели' })
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  const sent = page.waitForRequest(
    (r) => r.url().includes('/art/stream') && r.postData()?.includes('"controller":"model"') === true,
  )
  await box.locator('.lab').getByRole('button', { name: 'Начать диалог' }).click()
  expect((await sent).postDataJSON().request.dialogue.archiveId).toBeTruthy()
})
