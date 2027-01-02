import { nativeHost } from '../api/native'
import { tr, useLanguage } from '../i18n'
import { Attach, AttachmentPreview } from './Attachment'
import { useHostQueue } from './HostQueue'
import { TaskCenter } from './TaskCenter'
import { FileTool, FileDialog } from './Workspace'
import { WriteCode, type Snippet } from '../markdown/CodeBlock'
import { useVoiceSupport, Voice } from './Voice'
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { createRoot } from 'react-dom/client'
import { defaultChatTokens } from '../../../client/prompt.mjs'
import { ownerApi, themes, type Theme, type Target } from '../api/owner'
import { RequestError } from '../api/transport'
import { Threads, thinkingLimit } from '../state/threads'
import { Visuals } from '../markdown/Markdown'
import { BookmarkContext, CopyLink, OpenBookmark, useBookmarks } from './Bookmarks'
import { Modal } from '../components/Modal'
import { BranchBar } from '../owner/BranchBar'
import { restoreCursor, useMobileResume } from './mobileResume'
import { ReadingControls } from '../owner/ReadingControls'
import { shortcut } from '../owner/shortcuts'
import { Composer } from '../components/Composer'
import { QuestionQueue } from '../components/QuestionQueue'
import { Graph, type GraphRequest } from '../math/Graph'
import { Diagram } from './Diagram'
import { ProjectBadge } from '../owner/Projects'
import { MessageSearch } from './MessageSearch'
import { History } from './History'
import { RunLink } from './Exchange'
import { Feed, type Navigation } from './Feed'
import { Notebook } from './Notebook'
import { Editor, useActions, type Edit } from './Editor'
import { useModels } from './useModels'
import { MemoryPanel, loaded } from './MemoryPanel'
import { ekzaTransport } from '../api/access'
import { OwnerSession, lockRemote } from './Remote'
import { TemporaryChat } from './TemporaryChat'
import { Sharing } from './Sharing'
import { Preferences } from './Preferences'
import { AgentPanel, agentPreferences } from './AgentSettings'
import { ModePicker } from './ModePicker'
import { SettingsDialog } from './Appearance'
import { useTypography } from './useTypography'
import { questionRecovery } from '../state/questionRecovery'
import '../style.css'
import './style.css'

const Studio = lazy(() => import('./studio/Studio'))
const ConversationMap = lazy(() => import('./ConversationMap'))
const start = new URLSearchParams(location.search).get('view')
const privateGpu = document.documentElement.dataset.privateGpu === 'true'
const remote = document.documentElement.dataset.remote === 'true'
const launch = !remote && /^#[a-f0-9]{64}$/.test(location.hash) ? location.hash.slice(1) : ''
if (launch) {
  if (sessionStorage.getItem('token') !== launch) questionRecovery.prune()
  sessionStorage.setItem('token', launch)
}
const resumeKey = ekzaTransport()?.resumeKey
const cursor = restoreCursor(resumeKey)
history.replaceState(
  null,
  '',
  location.search.startsWith('?chat=') ? '/' + location.search : (cursor?.path ?? '/'),
)
const mobile = matchMedia('(max-width:920px)')

function useAppearance(threads: Threads) {
  const api = threads.api
  const [theme, set] = useState(() => {
    if (nativeHost) {
      try {
        const saved = localStorage.getItem('kepos.native.theme')
        if (saved && Object.hasOwn(themes, saved)) return saved as Theme
      } catch {
        /* Storage is optional. */
      }
    }
    return document.documentElement.dataset.theme as Theme
  })
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  const [visible, show] = useState(!mobile.matches)
  const writes = useRef(Promise.resolve())
  useEffect(() => {
    const resize = () => show(!mobile.matches)
    mobile.addEventListener('change', resize)
    return () => mobile.removeEventListener('change', resize)
  }, [])
  useLayoutEffect(() => {
    document.body.classList.toggle('collapsed', !visible)
  }, [visible])
  const choose = useCallback(
    (theme: Theme) => {
      set(theme)
      document.documentElement.dataset.theme = theme
      writes.current = writes.current
        .then(async () => {
          if (nativeHost) localStorage.setItem('kepos.native.theme', theme)
          else await api.call('/theme', { theme })
        })
        .catch(() => threads.notice(tr('Тема изменена в этой вкладке. Не удалось сохранить выбор на диске.')))
    },
    [threads],
  )
  return { theme, choose, visible, show }
}

type Panel =
  | 'studio'
  | 'temporary'
  | 'temporary-memory'
  | 'map'
  | 'tree'
  | 'preferences'
  | 'sharing'
  | 'memory'
  | 'tasks'
  | GraphRequest
function Kepos({ credential }: { credential: string }) {
  useLanguage()
  const [api] = useState(() => ownerApi(credential, remote))
  const [panel, setPanel] = useState<Panel | undefined>(
    start === 'guest' && !remote
      ? 'sharing'
      : start === 'math'
        ? { mode: 'yang', expression: 'sin(x)' }
        : undefined,
  )
  const [dialog, openFile] = useState<{ snippet?: Snippet }>()
  const writeCode = useCallback((snippet: Snippet) => openFile({ snippet }), [])
  const localOwner = !remote && !privateGpu && !ekzaTransport()
  const localFiles = !nativeHost && localOwner
  const voice = useVoiceSupport(localOwner || ekzaTransport() ? api.voice : undefined)
  const [guard, warn] = useState<{ message: string; pick?: (id: string) => void }>({ message: '' })
  const memory = useCallback((message = '', pick?: (id: string) => void) => {
    warn({ message, pick })
    setPanel('memory')
  }, [])
  const ekza = ekzaTransport()
  const [agent] = useState(() => (localOwner || ekza ? agentPreferences() : undefined))
  const [threads] = useState(
    () =>
      new Threads(
        api,
        (error) => {
          if (error instanceof RequestError && error.status === 412) memory(error.message)
        },
        // Keep ordinary Ekza chat on /send, including older personal hosts.
        agent && ((mode) => (localFiles || mode === 'agent' ? agent.read() : undefined)),
        localOwner ? questionRecovery : undefined,
      ),
  )
  const {
    chat,
    chats,
    archive,
    projects,
    power,
    replyLength,
    chatThinking,
    autoContinue,
    budget,
    activity,
    notice,
    busy,
    uncertain,
    draft,
    attachment,
    file,
    mode,
    pending,
    temporary,
    revision,
    focus,
  } = useSyncExternalStore(threads.subscribe, threads.snapshot)
  const [guest, badge] = useState(false)
  const [notes, notebook] = useState(false)
  const [edit, editor] = useState<Edit>()
  const working = activity.length > 0
  const navigation = useRef<Navigation>(null)
  const { theme, choose, visible, show } = useAppearance(threads)
  const appearance = useTypography(theme, choose, true)
  const hub = useModels(
    api,
    threads.notice,
    panel === 'memory' || panel === 'temporary-memory',
    badge,
    memory,
  )
  const { model, select, restore, models, allowMultiple } = hub
  const selectedModel = models.find((entry) => entry.id === hub.selection)
  const computer = ekza && hub.capabilities?.computer
  const resident = hub.memory && hub.resident.has(model)
  const manual = !!file && !file.managed
  const support = hub.capabilities?.attachments
  const pick =
    support && !manual && mode === 'chat' && model.startsWith('ollama:')
      ? (file: File) => void threads.pickAttachment(file, support.pdf)
      : undefined
  // The catalog already verifies the transport's scope. A branch-only
  // relay can run an agent without permission to inspect a local project.
  const canAct = !!agent && !!hub.capabilities?.agent
  const studio = localOwner && nativeHost && hub.capabilities?.studio === true
  const [initialRun, showRun] = useState<string>()
  const [runLinks, setRunLinks] = useState<{ chat: string; turn: string; id: string }[]>([])
  const runLink = useCallback(
    (turn: string) => {
      const match = runLinks.find((item) => item.chat === chat.id && item.turn === turn)
      return match ? (
        <button
          className="studio-link"
          onClick={() => {
            showRun(match.id)
            setPanel('studio')
          }}
        >
          {tr('Ход агента')} ↗
        </button>
      ) : null
    },
    [runLinks, chat.id],
  )
  const [assistant, setAssistant] = useState(false)
  const [suggestions, setSuggestions] = useState(0)
  const eligible = studio && !file && !attachment
  useEffect(() => {
    if (!eligible || mode !== 'chat') setAssistant(false)
  }, [eligible, mode])
  const personal = eligible && assistant && mode === 'chat'
  const personalOptions = personal ? { assistant: true as const } : {}
  useEffect(() => {
    if (!studio || panel === 'studio' || working) return
    const controller = new AbortController()
    async function count() {
      try {
        const response = await api.call('/studio', { action: 'pending' }, controller.signal)
        if ('pending' in response && !controller.signal.aborted) {
          setSuggestions(response.pending)
          setRunLinks(response.turns ?? [])
        }
      } catch {
        /* The indicator is optional when the local host is busy. */
      }
    }
    void count()
    // Suggestions may arrive just after the answer was delivered.
    const timers = personal ? [1500, 6000, 20000].map((delay) => window.setTimeout(count, delay)) : []
    return () => {
      controller.abort()
      timers.forEach((id) => clearTimeout(id))
    }
  }, [api, studio, working, panel, personal])
  const hasTasks = (nativeHost || (localFiles && canAct)) && !!hub.capabilities?.tasks
  const taskGroup = useMemo(
    () => (hasTasks && !chat.id ? crypto.randomUUID() : undefined),
    [hasTasks, revision, chat.id],
  )
  const queue = useHostQueue(
    api.tasks,
    threads,
    hasTasks,
    panel === 'tasks',
    !nativeHost || !!hub.capabilities?.core?.recovery,
  )
  const transfer = useCallback(
    (question: string, next: 'chat' | 'agent') => {
      const state = threads.snapshot()
      if (state.file && !state.file.managed) {
        threads.notice(tr('Отключите файл ручной правки перед сменой режима.'))
        return
      }
      if (state.draft.trim() && state.draft !== question) {
        threads.notice(tr('В поле ввода уже есть черновик. Сохраните или очистите его перед переносом.'))
        return
      }
      threads.setMode(next)
      threads.prefill(question)
    },
    [threads],
  )
  const last = chat.turns.at(-1)
  const actions = useActions(
    threads,
    editor,
    notebook,
    model,
    allowMultiple,
    canAct ? transfer : undefined,
    (localFiles || hub.capabilities?.core?.programPicker) &&
      !file &&
      !busy &&
      !uncertain &&
      last?.branch === chat.branch
      ? last
      : undefined,
    localOwner && hub.capabilities?.core?.siteDownload,
  )
  function sendMessage() {
    void threads.send({ model, allowMultiple, ...personalOptions })
  }
  const visuals = useMemo(
    () => ({
      plot: (expression: string) => setPanel({ mode: 'slope', expression }),
      diagram: (source: string) => <Diagram source={source} key={theme} />,
    }),
    [theme],
  )

  useEffect(() => {
    void threads.refresh()
  }, [threads])
  useEffect(() => {
    openFile(undefined)
    notebook(false)
    if (mobile.matches) show(false)
  }, [revision, show])
  useEffect(() => {
    if (!guest || panel === 'sharing') return
    const timer = setInterval(() => {
      void api
        .call('/guest', { action: 'status' })
        .then((info) => badge(!!info.expires))
        .catch(() => {})
    }, 5000)
    return () => clearInterval(timer)
  }, [guest, panel])
  useEffect(() => {
    if (!working && chat.id) void hub.scan()
  }, [working, chat.id, hub.scan])
  // A bookmark may resolve before the catalogue. Only restore the model on
  // explicit visits, never on a fork, a draft change or a streaming update.
  const [preference, prefer] = useState<{ revision: number; model: string }>()
  const open = useCallback(
    async (target: Target) => {
      const result = await threads.open(target)
      const previous = result?.turns.at(-1)?.model
      if (previous) prefer({ revision: threads.snapshot().revision, model: previous })
      return result
    },
    [threads],
  )
  useEffect(() => {
    if (!preference || !models.length) return
    prefer(undefined)
    if (preference.revision !== revision) return
    restore(preference.model)
  }, [preference, revision, models, restore])
  const links = useBookmarks(threads, chat, open, navigation)
  const resumeReading = useMobileResume(resumeKey, cursor, chat, revision, navigation)
  const close = () => setPanel(undefined)
  const hide = useCallback(() => show(false), [show])
  const invite = useCallback(() => setPanel('sharing'), [])
  const refresh = () => {
    threads.notice('')
    void threads.refresh()
    void hub.refresh()
    void hub.scan()
  }
  const incompatible =
    localOwner &&
    !manual &&
    hub.capabilities &&
    !hub.capabilities.protocol &&
    (localFiles || !!hub.capabilities.core?.tools)
  const unavailable = mode === 'agent' && !canAct && !manual
  const missing = incompatible
    ? tr('Перезапустите локальный сервер через make kepos и откройте новую вкладку.')
    : unavailable
      ? tr('Агент недоступен. Выберите «Чат», чтобы отправить текст.')
      : model
        ? ''
        : models.length
          ? tr('Выберите модель под полем ввода.')
          : hub.launcher
            ? tr('Запустите профиль llama.cpp в разделе «Настройки → Модели».')
            : privateGpu
              ? tr('Проверьте доступность Ekza GPU на домашнем компьютере и нажмите ↻.')
              : tr('Запустите llama.cpp на порту 8080 или Ollama, затем нажмите ↻.')
  return (
    <Visuals.Provider value={visuals}>
      <button
        id="shade"
        aria-label={tr('Закрыть историю')}
        hidden={!visible || !mobile.matches}
        onClick={hide}
      />
      <History
        archive={nativeHost ? archive : undefined}
        artHub={nativeHost || (!!ekza && hub.capabilities?.artStream === true) ? hub : undefined}
        artGuard={privateGpu ? undefined : memory}
        visitTurn={links.visit}
        bookmark={
          <>
            <OpenBookmark visit={links.visit} disabled={working} />
            <MessageSearch api={api} chats={chats} visit={links.visit} busy={working} />
          </>
        }
        threads={threads}
        invite={localOwner && (!nativeHost || hub.capabilities?.core?.guestSharing) ? invite : undefined}
        {...{ chats, projects, hide, guest, busy: working, actions, open }}
        lock={ekzaTransport()?.leave ?? (remote ? lockRemote : undefined)}
        id={chat.id}
        branch={chat.branch}
      />
      <main>
        <header>
          <button
            id="showHistory"
            className="icon"
            aria-label={tr('Открыть историю Kepos')}
            title={tr('Открыть историю Kepos')}
            onClick={() => show(true)}
          >
            ☰<span className="kepos-mark" aria-hidden />
          </button>
          <div className="spacer" />
          {studio && (
            <button
              id="openStudio"
              aria-haspopup="dialog"
              aria-label={tr('Студия агентов')}
              title={tr('Студия агентов')}
              onClick={() => {
                showRun(undefined)
                setPanel('studio')
              }}
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden
              >
                <path d="M5 10h3c3 0 1-6 4-6h2M8 10c3 0 1 6 4 6h2" />
                <circle cx="3" cy="10" r="2" />
                <circle cx="16" cy="4" r="2" />
                <circle cx="16" cy="16" r="2" />
              </svg>
              <span>{tr('Студия')}</span>
              {suggestions > 0 && <b title={tr('На проверке')}>{suggestions}</b>}
            </button>
          )}
          {hasTasks && (
            <button
              id="openTasks"
              aria-label={tr('Задачи')}
              title={
                nativeHost && !hub.capabilities?.core?.fileSets
                  ? tr('Фоновая очередь')
                  : tr('Фоновая очередь и несколько файлов')
              }
              aria-haspopup="dialog"
              onClick={() => setPanel('tasks')}
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="M2 5l1.5 1.5 3-3M10 5h8M2 11l1.5 1.5 3-3M10 11h8M3 16h3m4 0h8" />
              </svg>
              <span>{tr('Задачи')}</span>
              {!!(queue.pending || queue.attention) && <b>{queue.pending || '!'}</b>}
            </button>
          )}
          <button
            hidden={privateGpu}
            id="memory"
            title={tr('Модели в памяти')}
            aria-label={tr('Модели в памяти')}
            onClick={() => memory()}
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden
            >
              <rect x="2" y="5" width="16" height="10" rx="1.5" />
              <path d="M5 8v4m3-4v4m4-4v4m3-4v4m-9 3v2m4-2v2m4-2v2" />
            </svg>
            <span className="header-text">{tr('Память') + ' '}</span>
            <span id="loaded">{hub.scanError ? '?' : loaded(hub.memory)}</span>
          </button>
          <button
            id="settings"
            aria-label={tr('Настройки')}
            title={tr('Настройки')}
            aria-haspopup="dialog"
            onClick={() => setPanel('preferences')}
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              aria-hidden
            >
              <path d="M3 6h8m4 0h2M3 14h2m4 0h8" />
              <circle cx="13" cy="6" r="2.2" />
              <circle cx="7" cy="14" r="2.2" />
            </svg>
            <span>{tr('Настройки')}</span>
          </button>
          {chat.id && (
            <button
              id="openMap"
              aria-label={tr('Карта беседы')}
              title={
                busy
                  ? tr('Карта будет доступна после ответа')
                  : tr('Карта беседы · Дерево 3D —') + ' ' + shortcut('T')
              }
              disabled={busy}
              onClick={() => setPanel('map')}
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                aria-hidden="true"
              >
                <circle cx="5" cy="4" r="2.2" />
                <circle cx="5" cy="16" r="2.2" />
                <circle cx="15" cy="16" r="2.2" />
                <path d="M5 6v8M5 7c0 5 10 0 10 7" />
              </svg>
              <span className="header-text">{tr('Карта')}</span>
            </button>
          )}
          {chat.id && <CopyLink action={links.copy} branch={chat.branch !== 'root'} />}
          <button
            id="notes"
            title={tr('Заметки')}
            aria-label={tr('Заметки')}
            aria-controls="notebook"
            aria-expanded={notes}
            onClick={() => notebook(!notes)}
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden
            >
              <path d="M5 2h10q2 0 2 2v9l-5 5H5q-2 0-2-2V4q0-2 2-2ZM12 18v-5h5M6 6h8m-8 4h6" />
            </svg>
            <span className="header-text">{tr('Заметки') + ' '}</span>
            <span id="count">{chat.notes.length + temporary.length}</span>
          </button>
          <ReadingControls
            resume={resumeReading}
            stop={busy ? threads.stop : undefined}
            openTree={chat.id && !busy ? () => setPanel('tree') : undefined}
          />
          <button
            id="openTemporary"
            className="icon"
            aria-label={tr('Чат без истории')}
            title={tr('Чат без истории')}
            disabled={working}
            aria-haspopup="dialog"
            onClick={() => setPanel('temporary')}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M4.6 16.8A9.2 9.2 0 1 1 9 20.6" strokeDasharray="3 3.2" />
              <path d="m4.6 16.8-1 4.5L9 20.6M8 11.7h.2m3.7 0h.2m3.7 0h.2" />
            </svg>
          </button>
        </header>
        <BookmarkContext.Provider value={chat.id ? links.copy : null}>
          <WriteCode.Provider value={localOwner && !busy && chat.id && !pending ? writeCode : undefined}>
            <RunLink.Provider value={studio ? runLink : undefined}>
              <Feed
                key={revision}
                ref={navigation}
                chat={chat}
                pending={pending}
                actions={actions}
                traceFor={threads.traceFor}
                continueAnswer={
                  nativeHost && !working && !pending && !uncertain ? threads.continueAnswer : undefined
                }
              />
            </RunLink.Provider>
          </WriteCode.Provider>
        </BookmarkContext.Provider>
        <Composer
          model={{
            host: computer
              ? {
                  name: computer,
                  status:
                    !model || hub.scanError || resident === undefined
                      ? ''
                      : resident
                        ? tr('в памяти')
                        : tr('Загрузится при запросе'),
                  refresh: hub.scan,
                }
              : undefined,
            thinking:
              (canAct || api.supportsThinking) &&
              mode === 'chat' &&
              !manual &&
              model &&
              selectedModel?.thinking !== false
                ? {
                    enabled: chatThinking,
                    reason: thinkingLimit(replyLength, power, budget),
                    change: threads.setChatThinking,
                  }
                : undefined,
            name: selectedModel?.name.replace(/^(?:Ollama|llama\.cpp) · /, '') || tr('Выберите модель'),
            picker: (
              <>
                <select
                  id="model"
                  aria-label={computer ? tr('Модель') + ' · ' + computer : tr('Локальная модель')}
                  value={hub.selection}
                  disabled={busy || !!hub.loading}
                  onChange={(e) => void hub.choose(e.target.value)}
                >
                  {!hub.selection && (
                    <option value="" disabled>
                      {tr('Выберите модель')}
                    </option>
                  )}
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {hub.option(m)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  id="refresh"
                  className="icon"
                  title={tr('Обновить список моделей')}
                  aria-label={tr('Обновить список моделей')}
                  disabled={busy || !!hub.loading}
                  onClick={refresh}
                >
                  ↻
                </button>
              </>
            ),
          }}
          addFile={busy ? undefined : pick}
          preview={attachment && <AttachmentPreview file={attachment} change={threads.setAttachment} />}
          fileTool={
            <>
              {pick && <Attach pick={pick} pdf={!!support?.pdf} busy={busy} />}
              {localOwner && !file && !attachment && (
                <FileTool
                  editIcon={!!pick}
                  open={() => openFile({})}
                  detach={() => threads.attach()}
                  busy={busy}
                />
              )}
            </>
          }
          modeControl={
            attachment ? null : unavailable && !incompatible ? (
              <button type="button" className="minor" onClick={() => threads.setMode('chat')}>
                {tr('Выбрать «Чат»')}
              </button>
            ) : (canAct || eligible) && !manual ? (
              <ModePicker
                chatOnly={!canAct}
                assistant={
                  eligible
                    ? {
                        active: personal,
                        enable: () => {
                          if (
                            !assistant &&
                            !window.confirm(
                              tr(
                                'Включить ассистента в обычных чатах этой вкладки? Он сможет использовать подтверждённую память и предлагать новые записи. Подтверждение и удаление доступны в Студии.',
                              ),
                            )
                          )
                            return
                          threads.setMode('chat')
                          setAssistant(true)
                        },
                      }
                    : undefined
                }
                showFileHints={canAct}
                outputCheck={localOwner && hub.capabilities?.core?.outputCheck}
                conditionalRepair={localOwner && hub.capabilities?.core?.conditionalRepair}
                mode={mode}
                change={(next) => {
                  setAssistant(false)
                  threads.setMode(next)
                }}
                draft={draft}
                file={file?.name}
                computer={ekza ? computer || tr('Личный компьютер') : undefined}
                detach={ekza && file && !busy ? () => threads.attach() : undefined}
              />
            ) : null
          }
          agentMode={canAct && mode === 'agent' && !manual}
          voice={
            voice && !working && !panel && !edit && !dialog ? (
              <Voice
                request={voice}
                key={revision + '/' + mode}
                reviewOnly={mode === 'agent' || manual}
                result={(text, send) => {
                  const state = threads.snapshot()
                  if (state.revision !== revision || state.busy) return
                  const combined = [state.draft.trimEnd(), text].filter(Boolean).join(' ')
                  if (combined.length > 8000) {
                    threads.notice(tr('Недостаточно места для диктовки. Сократите сообщение.'))
                    return
                  }
                  if (send && model && mode === 'chat' && state.mode === 'chat' && !manual && !incompatible) {
                    threads.type(combined)
                    sendMessage()
                  } else threads.prefill(combined)
                }}
              />
            ) : null
          }
          power={{
            mode: power,
            change: threads.setPower,
            engine: model.startsWith('ollama:') ? 'ollama' : 'llama',
          }}
          autoTokens={model ? defaultChatTokens(model) : undefined}
          replyLength={replyLength}
          setReplyLength={threads.setReplyLength}
          continuation={
            nativeHost
              ? {
                  enabled: autoContinue,
                  change: threads.setAutoContinue,
                  ...(mode === 'chat' && { budget, setBudget: threads.setBudget }),
                }
              : undefined
          }
          value={draft}
          change={threads.type}
          send={sendMessage}
          addToQueue={() => void threads.send({ model, allowMultiple, ...personalOptions }, 'queue')}
          stop={threads.stop}
          notice={hub.loading ? tr('Загрузка ·') + ' ' + hub.loading + '…' : notice || missing}
          sendDisabled={!model || !!incompatible || unavailable || (!!attachment && !attachment.content)}
          busy={busy}
          queued={activity.indexOf(chat.branch) > 0}
          enqueue={!busy && working}
          focus={focus}
        >
          {localOwner && file && (
            <FileTool
              file={file}
              chatOnly={mode === 'chat'}
              open={() => openFile({})}
              detach={() => threads.attach()}
              busy={busy}
            />
          )}
          <ProjectBadge projects={projects} project={chat.project} />
          <BranchBar api={threads.api} prune={actions.prune} chat={chat} activity={activity} open={open} />
          <QuestionQueue threads={threads} />
        </Composer>
        {notes && (
          <Notebook
            notes={chat.notes}
            temporary={temporary}
            discard={threads.discard}
            actions={actions}
            close={() => notebook(false)}
            jump={(anchor) => {
              if (innerWidth <= 1100) notebook(false)
              navigation.current?.jump(anchor)
            }}
          />
        )}
      </main>
      {(panel === 'map' || panel === 'tree') && (
        <Suspense fallback={null}>
          <ConversationMap
            key={chat.id}
            initialTree={panel === 'tree'}
            {...{ threads, chat, model, actions, open, navigation, close }}
            allowMultiple={allowMultiple}
            autoAvailable
          />
        </Suspense>
      )}
      {(panel === 'temporary' || panel === 'temporary-memory') && (
        <TemporaryChat
          voice={voice}
          request={api.temporary}
          guard={
            privateGpu
              ? undefined
              : (message, pick) => {
                  warn({ message, pick })
                  setPanel('temporary-memory')
                  void hub.scan()
                }
          }
          {...{ model, models, allowMultiple, power, replyLength, close }}
          choose={hub.choose}
          option={hub.option}
          loading={hub.loading}
          save={(turns) => api.call('/tree/import', { action: 'saveTemporary', turns })}
          visit={async (target, draft, selected) => {
            await threads.refresh()
            if (!(await threads.openSavedTemporary(target, draft))) return false
            select(selected)
            close()
            return true
          }}
        />
      )}
      {panel === 'sharing' && <Sharing {...{ api, hub, close, badge }} />}
      {(panel === 'memory' || panel === 'temporary-memory') && (
        <MemoryPanel
          {...{ api, hub }}
          close={panel === 'temporary-memory' ? () => setPanel('temporary') : close}
          message={guard.message}
          pick={guard.pick}
          edit={editor}
        />
      )}
      {panel === 'studio' && studio && (
        <Suspense fallback={null}>
          <Studio
            {...{ api, model, models, close, projects, initialRun }}
            visit={(dest) => {
              close()
              links.visit(dest)
            }}
          />
        </Suspense>
      )}
      {panel === 'tasks' && hasTasks && (
        <TaskCenter
          agentQueue={canAct && hub.capabilities?.core?.tools}
          fileSets={canAct && hub.capabilities?.core?.fileSets}
          key={revision}
          group={taskGroup}
          {...{ threads, model, queue, allowMultiple, close }}
          visit={(job) => {
            threads.prepareVisit(
              job,
              job.execution?.mode === 'agent' && ['create', 'edit'].includes(job.execution.operation ?? '')
                ? job.turn
                : undefined,
            )
            close()
            links.visit({ id: job.id, branch: job.branch, turn: job.turn, side: 'answer' })
          }}
        />
      )}
      {panel === 'preferences' && (
        <SettingsDialog
          appearance={appearance}
          close={close}
          working={working}
          agent={agent && canAct && <AgentPanel preferences={agent} core={hub.capabilities?.core} />}
        >
          {privateGpu ? (
            <p>
              {tr(
                'Личная модель Ekza GPU. История хранится на домашнем компьютере. Для беседы без сохранения откройте «Чат без истории».',
              )}
              {ekza &&
                canAct &&
                ' ' +
                  tr(
                    'В режиме «Агент» файлы создаются в папке ветки на выбранном компьютере. Изменять можно только созданные агентом файлы текущего запуска сервиса. Доступа к терминалу и другим папкам нет.',
                  )}
            </p>
          ) : (
            <Preferences {...{ api, hub, close, memory }} />
          )}
        </SettingsDialog>
      )}
      {typeof panel === 'object' && <Graph initial={panel} close={close} ask={threads.prefill} />}
      {localOwner && dialog && (
        <FileDialog
          target={chat}
          threads={threads}
          file={file}
          snippet={dialog.snippet}
          close={() => openFile(undefined)}
        />
      )}
      {edit && <Editor key={edit.title} edit={edit} close={() => editor(undefined)} />}
      {links.feedback && (
        <div className="link-feedback" role="status">
          {links.feedback}
        </div>
      )}
      {links.manual && (
        <Modal id="manualLink" title={tr('Ссылка на переписку')} close={links.clear}>
          <p>{tr('Скопируйте адрес. Ссылка работает только с доступом к вашей истории Kepos.')}</p>
          <input
            data-focus
            readOnly
            type="text"
            aria-label={tr('Ссылка')}
            value={links.manual}
            onFocus={(e) => e.currentTarget.select()}
          />
        </Modal>
      )}
    </Visuals.Provider>
  )
}
createRoot(document.getElementById('root')!).render(
  ekzaTransport() ? (
    <Kepos credential="" />
  ) : (
    <OwnerSession remote={remote} launch={launch}>
      {(key) => <Kepos credential={key} />}
    </OwnerSession>
  ),
)
