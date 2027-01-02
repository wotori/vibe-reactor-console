import { tr } from '../i18n'
import { useEffect, useState } from 'react'
import {
  agentSettings,
  checkDurations,
  defaultAgent,
  maxRepairs,
} from '../../../client/strategy-settings.mjs'
import { availableEdits, type AgentSettings, type CoreCapabilities } from '../api/owner'
import './agent-settings.css'

const storageKey = 'kepos.agent.v2'
const previousKey = 'kepos.agent.v1'

// The owner takes a fresh snapshot for each job, including queued forks.
// When storage is blocked, keep the last selection for the lifetime of the tab.
export function agentPreferences() {
  let temporary: AgentSettings | undefined
  function save(value: AgentSettings) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(value))
      temporary = undefined
    } catch {
      temporary = value
    }
  }
  function read() {
    if (temporary) return temporary
    try {
      const current = localStorage.getItem(storageKey)
      const value = current ?? localStorage.getItem(previousKey)
      if (value) {
        const settings = agentSettings(JSON.parse(value))
        // The old 'chat' strategy never grants a mode. Every new tab opens in Chat.
        if (settings.strategy === 'chat') settings.strategy = 'repair'
        if (current === null) save(settings)
        return settings
      }
    } catch {
      // Ignore malformed or unavailable preferences.
    }
    return agentSettings()
  }
  return {
    read,
    save,
    get temporary() {
      return !!temporary
    },
  }
}

export function AgentPanel({
  preferences,
  core,
}: {
  preferences: ReturnType<typeof agentPreferences>
  core?: CoreCapabilities
}) {
  const [settings, set] = useState(preferences.read)
  const { strategy, checkSeconds, maxRepairs: retries, thinking } = settings
  const variants = availableEdits(core)
  const editProfile =
    settings.editProfile && variants.includes(settings.editProfile) ? settings.editProfile : 'classic-v1'
  const changed =
    editProfile !== 'classic-v1' ||
    settings.draftProfile === 'compact-v1' ||
    strategy !== defaultAgent.strategy ||
    thinking !== defaultAgent.thinking ||
    retries !== defaultAgent.maxRepairs ||
    checkSeconds !== defaultAgent.checkSeconds
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) set(preferences.read())
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [preferences])
  function change(patch: Partial<AgentSettings>) {
    const next = agentSettings(patch === defaultAgent ? defaultAgent : { ...settings, ...patch })
    preferences.save(next)
    set(next)
  }
  return (
    <div className="agent-settings">
      {core && (
        <div className="agent-core" role="note">
          <strong>Kepos Core · Rust</strong>
          {tr('Точечные правки и генерация по частям доступны в режиме «До успешной проверки».')}
          {core.recovery && ' ' + tr('При перезапуске ядро сверяет состояние очереди задач.')}
          {core.editReview && (
            <p>
              {tr('Проверка задачи и ошибок добавляет два запроса к модели на каждую точечную правку.')}{' '}
              {core.editReview === 'serial'
                ? tr('Проверки идут по очереди.')
                : tr('Проверки идут параллельно, кроме режимов «Экономичный» и «Баланс».')}
            </p>
          )}
          {!!core.readers?.length && (
            <details className="agent-readers">
              <summary>
                {tr('Навыки чтения')} · {core.readers.length}
              </summary>
              {tr('Поиск в текущем черновике. Каждый вызов расходует один шаг правки.')}
              {core.readers.map((id) => (
                <code key={id}>{id}</code>
              ))}
            </details>
          )}
        </div>
      )}
      <label className="agent-option">
        {tr('Стратегия')}
        <select
          aria-label={tr('Стратегия')}
          value={strategy}
          onChange={(e) => change({ strategy: e.currentTarget.value as AgentSettings['strategy'] })}
        >
          <option value="repair">{tr('До успешной проверки')}</option>
          <option value="once">{tr('Одна попытка')}</option>
        </select>
      </label>
      {core?.draftProfiles && (
        <label className="agent-option">
          {tr('Промпт генерации')}
          <select
            aria-label={tr('Промпт генерации')}
            value={settings.draftProfile ?? 'classic-v1'}
            onChange={(e) => change({ draftProfile: e.currentTarget.value as AgentSettings['draftProfile'] })}
          >
            <option value="classic-v1">{tr('Базовый · v1')}</option>
            <option value="compact-v1">{tr('Короткий · v1')}</option>
          </select>
        </label>
      )}
      {core?.editProfiles && strategy === 'repair' && (
        <label className="agent-option">
          {tr('Промпт правки')}
          <select
            aria-label={tr('Промпт правки')}
            value={editProfile}
            onChange={(e) => change({ editProfile: e.currentTarget.value as AgentSettings['editProfile'] })}
          >
            <option value="classic-v1">{tr('Базовый · v1')}</option>
            {variants.includes('precise-v1') && <option value="precise-v1">{tr('С примером · v1')}</option>}
            {variants.includes('memory-v1') && <option value="memory-v1">{tr('С памятью · v1')}</option>}
            {variants.includes('plan-v1') && <option value="plan-v1">{tr('По плану · v1')}</option>}
          </select>
        </label>
      )}
      <div className="agent-summary" aria-live="polite">
        {core?.draftProfiles && settings.draftProfile === 'compact-v1' && (
          <p>{tr('При создании файла инструкция короче, задача в конце запроса. Лимит ответа прежний.')}</p>
        )}
        {strategy === 'once' ? (
          tr(
            'Агент подготовит файл один раз. Если проверка не пройдёт, он сообщит об ошибке и оставит файл без изменений.',
          )
        ) : (
          <>
            {editProfile === 'precise-v1' && (
              <p>{tr('При правке файла модель увидит пример замены кода и вашу задачу в конце запроса.')}</p>
            )}
            {editProfile === 'memory-v1' && (
              <p>
                {tr(
                  'Модель видит до трёх последних замен и версию с ошибкой. Эта память действует в пределах одной задачи.',
                )}
              </p>
            )}
            {editProfile === 'plan-v1' && (
              <p>
                {tr(
                  'Модель выделяет до четырёх требований и сверяет их с изменениями. План и сверка расходуют дополнительные вызовы.',
                )}
              </p>
            )}
            <strong>{tr('До {n} попыток').replace('{n}', String(retries + 1))}</strong>
            {tr(
              'После ошибки агент попробует исправить файл. Он остановится, когда проверка пройдёт или закончатся попытки. Если ответ оборвётся по лимиту, агент продолжит файл по частям. До четырёх частей на попытку.',
            )}
          </>
        )}
      </div>
      {strategy === 'repair' && (
        <div className="agent-repairs">
          <label htmlFor="agent-repairs">{tr('Исправлений после ошибки')}</label>
          <output htmlFor="agent-repairs">{retries}</output>
          <input
            id="agent-repairs"
            type="range"
            aria-label={tr('Исправлений после ошибки')}
            min={1}
            max={maxRepairs}
            value={retries}
            onChange={(e) => change({ maxRepairs: e.currentTarget.valueAsNumber })}
          />
        </div>
      )}
      <div>
        <label className="agent-option">
          {tr('Время проверки запуска')}
          <select
            aria-label={tr('Время проверки запуска')}
            value={checkSeconds}
            onChange={(e) => change({ checkSeconds: Number(e.currentTarget.value) })}
          >
            {checkDurations.map((seconds) => (
              <option key={seconds} value={seconds}>
                {seconds}
                {' ' + tr('с')}
              </option>
            ))}
          </select>
        </label>
        <div className="agent-hint">
          {tr('На Mac агент проверяет запуск Python и JavaScript на изолированной копии файла.')}{' '}
          {core?.gameProbe
            ? tr('В новых консольных играх на Python агент проверяет смену кадра после D и выход по Q.')
            : tr('Первый вывод подтверждает только запуск программы.')}
          {core?.outputCheck && (
            <p>
              {tr(
                'Для проверки результата добавьте последней строкой «Ожидаемый вывод: 42». Агент сохранит скрипт только при точном совпадении.',
              )}
            </p>
          )}
          {core?.siteRead && (
            <p>
              {tr(
                '«/site https://example.org/ Найди часы работы» — до пяти публичных HTML-страниц одного сайта. Без входа и JavaScript. Адрес и ответ сохранятся в истории.',
              )}
            </p>
          )}
          {core?.siteDownload && (
            <p>
              {tr(
                'Чтобы скачать один файл, напишите «Скачай PDF с https://example.org/» или отправьте /download и прямую ссылку. Файлы до 10 МиБ сохраняются в ~/Downloads/Kepos на компьютере. Поддерживаются TXT, PDF, CSV, JSON, PNG, JPEG и WebP.',
              )}
            </p>
          )}
          {core?.sdkTest && (
            <p>
              {tr(
                'Для TypeScript SDK отправьте «/test ~/git/my-app». Агент проверит типы и запустит один тест Mocha на копии. Чтобы сохранить прошедший тест, сразу отправьте /save-test.',
              )}
            </p>
          )}
          {core?.conditionalRepair && (
            <p>
              {tr(
                '«Запусти demo.py, если будет ошибка — исправь её». Агент проверит исходный файл. Правка начнётся только при ошибке и сохранится после повторной проверки.',
              )}
            </p>
          )}
        </div>
      </div>
      <div>
        <label className="agent-option">
          {tr('Краткий план агента')}
          <input
            type="checkbox"
            checked={thinking}
            onChange={(e) => change({ thinking: e.currentTarget.checked })}
          />
        </label>
        <div className="agent-hint">
          {tr(
            'При создании или изменении файла агент может показать план. Этапы работы видны всегда. Для обычного чата выберите «Сразу» или «Обдумать» в меню модели.',
          )}
        </div>
      </div>
      <div className="appearance-actions">
        <span>
          {preferences.temporary
            ? tr('Изменения действуют до перезагрузки вкладки.')
            : tr('Изменения сохраняются в браузере и действуют со следующего запроса.')}
        </span>
        <button type="button" disabled={!changed} onClick={() => change(defaultAgent)}>
          {tr('Вернуть по умолчанию')}
        </button>
      </div>
    </div>
  )
}
