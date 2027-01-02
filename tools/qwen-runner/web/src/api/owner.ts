import { nativeHost } from './native'
import type { StudioRequest, StudioResponse } from './studio'
import { tr } from '../i18n'
import type { Attachment } from '../state/attachment'
import { taskClient } from './tasks'
import { type agentSettings, editProfiles } from '../../../client/strategy-settings.mjs'
import type { Execution, Selection } from '../../../client/turn-protocol.mjs'
import type { Marker } from '../../../client/markers.mjs'
import { ekzaTransport } from './access'
import type { Energy, GenerationBudget, PowerMode } from '../state/energy'
import type { ReplyLength } from '../../../client/prompt.mjs'
import type { TreeDocument, TreeView } from '../../../tree/document.mjs'
import { viaCloudflare } from './access'
import { readEvents, RequestError, transport, type Receipt } from './transport'
export type { Marker }
export type { Execution, Selection }
export type BranchCut = {
  branches: string[]
  questions: number
  snapshot?: { id: string; notes: number }[]
}
export type DiskFile = { name: string; source: string | null; version: string | null }
export type AgentSettings = ReturnType<typeof agentSettings>
export type WorkingFile = DiskFile & { proposal?: string; managed?: boolean; command?: string }
export type Target = { id: string; branch: string }
export type SearchHit = Target & { turn: string; side: 'question' | 'answer'; snippet: string }
export type Idea = { text: string; quote: string; start: number }
export type IdeaRequest = { id: string; turn: string; model: string; allowMultiple: boolean; auto?: boolean }
export type Thought = Idea & {
  marker?: Marker
  side: 'question' | 'answer'
  kind: 'note' | 'model'
  noteId?: string
  insight?: boolean
}
export type Turn = Target & {
  replyThinking?: boolean
  execution?: Execution
  energy?: Energy
  question: string
  answer: string
  model: string
  ideas?: Idea[]
}
export type TemporaryTurn = Pick<Turn, 'question' | 'answer' | 'model' | 'energy'>
export type Anchor = { at: string; side: 'question' | 'answer'; start: number; quote: string }
export type Note = Anchor & {
  insightAt?: number
  insight?: boolean
  marker?: Marker
  underline?: boolean
  id: string
  parent: string
  text: string
}
export type Branch = {
  variant?: true
  insights?: number
  id: string
  parent: string
  folder?: string
  title: string
  originalTitle?: string
}
export type Project = { id: string; name: string }
export type ProjectChange =
  | { action: 'create'; name: string }
  | { action: 'rename'; id: string; name: string }
  | { action: 'remove'; id: string }
  | { action: 'move'; id: string; chat: string }
export type Directions = { goals: string[]; areas: string[] }
export type Summary = {
  archived?: boolean
  revision?: number
  insights?: number
  directions?: Directions & { manual?: boolean }
  project?: string
  createdAt?: number
  estimatedDate?: boolean
  topicSizes?: number[]
  labels?: { categories: string[]; types: string[]; tags: string[] }
  id: string
  label: string
  questions: number
  branches: (Branch & { questions: number; forkAt: number })[]
}
export type Conversation = Target & {
  project?: string
  treeView?: TreeView
  turns: Turn[]
  branches: (Branch & Anchor)[]
  notes: Note[]
  title?: string
}
export type ReflectionProgress = {
  phase: 'waiting' | 'grouping' | 'checking'
  total: number
  assigned?: number
}
export type Topic = { title: string; turns: string[] }
export type GraphData = {
  treeShape?: { version: 1; nodes: [branch: number, parent: number | null, depth: number, lane: number][] }
  topics?: Topic[]
  title: string
  turns: (Target & {
    execution?: Execution
    question: string
    preview: string
    notes: number
    insights?: number
    ideas?: Thought[]
    analyzed?: boolean
  })[]
  branches: (Pick<Branch, 'id' | 'title'> & Omit<Anchor, 'start'> & { start?: number })[]
}
export type Model = { id: string; name: string; thinking?: boolean; file?: string; load?: string }
export type Settings = {
  defaults: string[]
  roots: string[]
  missing: string[]
  limited: boolean
  ollama: string
  models: (Model & { path: string })[]
}
export type Resident = Model & {
  modelId?: string
  key: string
  bytes: number
  engine: string
  basis: string
  weights?: number
  reason?: string
}
type Service = 'online' | 'offline' | 'unknown'
export type Memory = {
  total: number
  rows: Resident[]
  processes: boolean
  ollama: Service
  llama: Service
  busy: boolean
}
export type Invitation = { expires?: number; label?: string; used?: boolean; url?: string; code?: string }
export const themes = {
  oled: 'OLED · чёрная',
  green: 'Зелёная · классика',
  graphite: 'Графит',
  light: 'Светлая',
  matrix: 'Матрица',
}
export type Theme = keyof typeof themes
export type CoreCapabilities = {
  guestSharing?: boolean
  version: 1
  engine: 'rust'
  context: true
  tools: boolean
  recovery: boolean
  gameProbe: boolean
  fileSets?: boolean
  programPicker?: boolean
  conditionalRepair?: boolean
  outputCheck?: boolean
  sdkTest?: boolean
  siteRead?: boolean
  siteDownload?: boolean
  readers?: string[]
  editReview?: 'serial' | 'parallel'
  editProfiles?: boolean
  draftProfiles?: boolean
  editMemory?: boolean
  editVariants?: string[]
}
// Older owners expose two boolean flags. New owners list their supported IDs.
// Only known local profiles can be selected or attached to a queued action.
export function availableEdits(core?: CoreCapabilities): readonly string[] {
  if (!core?.editProfiles) return []
  if (core.editVariants) return editProfiles.filter((id) => core.editVariants!.includes(id))
  return core.editMemory ? ['classic-v1', 'precise-v1', 'memory-v1'] : ['classic-v1', 'precise-v1']
}
type Catalog = {
  studio?: boolean
  core?: CoreCapabilities
  attachments?: { version: number; pdf: boolean }
  models: Model[]
  canLaunch: boolean
  guest: boolean
  turnProtocol?: number
  replyThinking?: boolean
  agentAvailable?: boolean
  projectReview?: number
  agentScope?: 'branch'
  ownerTasks?: number
  computer?: string
  artStream?: boolean
}

// Project only the branch agent's prompt choices from a relay response.
function branchProfiles(config: { editVariants?: string[]; draftProfiles?: boolean } | undefined) {
  if (!config || !Array.isArray(config.editVariants) || config.draftProfiles !== true) return
  const core: CoreCapabilities = {
    version: 1,
    engine: 'rust',
    context: true,
    tools: true,
    recovery: false,
    gameProbe: false,
    editProfiles: true,
    editVariants: config.editVariants,
    draftProfiles: true,
  }
  return supportsAgentCore(core) ? core : undefined
}
function supportsAgentCore(core?: CoreCapabilities) {
  return (
    core?.version === 1 &&
    core.engine === 'rust' &&
    core.context === true &&
    core.tools === true &&
    typeof core.recovery === 'boolean' &&
    typeof core.gameProbe === 'boolean' &&
    (core.fileSets === undefined || core.fileSets === true) &&
    (core.programPicker === undefined || typeof core.programPicker === 'boolean') &&
    (core.editProfiles === undefined || core.editProfiles === true) &&
    (core.editMemory === undefined || (core.editMemory === true && core.editProfiles === true)) &&
    (core.editVariants === undefined ||
      (core.editProfiles === true &&
        Array.isArray(core.editVariants) &&
        core.editVariants.length <= 16 &&
        core.editVariants.includes('classic-v1') &&
        new Set(core.editVariants).size === core.editVariants.length &&
        core.editVariants.every((id) => typeof id === 'string' && /^[a-z0-9-]{1,48}$/.test(id)))) &&
    (core.draftProfiles === undefined || core.draftProfiles === true) &&
    (core.editReview === undefined || core.editReview === 'serial' || core.editReview === 'parallel') &&
    (core.readers === undefined ||
      (Array.isArray(core.readers) &&
        core.readers.length <= 8 &&
        new Set(core.readers).size === core.readers.length &&
        core.readers.every((id) => typeof id === 'string' && /^read_[a-z0-9_]{1,35}$/.test(id)))) &&
    (core.outputCheck === undefined || typeof core.outputCheck === 'boolean') &&
    (core.sdkTest === undefined || core.sdkTest === true) &&
    (core.siteRead === undefined || core.siteRead === true) &&
    (core.siteDownload === undefined || (core.siteRead === true && core.siteDownload === true)) &&
    (core.conditionalRepair === undefined || typeof core.conditionalRepair === 'boolean')
  )
}
type Policy = { allowMultiple: boolean; power?: PowerMode }
export type SendRequest = Target &
  Policy & {
    budget?: GenerationBudget
    autoContinue?: boolean
    question: string
    model: string
    replyLength?: ReplyLength
    project?: string
  } & (
    | { protocol: 1; requestId: string; thinking: boolean; selection: Selection; file?: never }
    | {
        protocol?: never
        assistant?: true
        attachment?: Attachment
        file?: Pick<DiskFile, 'name' | 'version'>
        selection?: never
        requestId?: string
        thinking?: never
        replyThinking?: boolean
      }
  )
export type ArtFavorite = {
  id: number
  saved: number
  card: { topic: string; title: string; body: string; source: string }
}
export type ArtTrail = { seen: string; topic: string; question: string }
export type VoiceStyle = 'expressive' | 'concise' | 'reflective' | 'storyteller'
export type Behavior = {
  drive: 'bond' | 'lead' | 'learn'
  empathy: number
  resolve: number
  curiosity: number
}
export type Character = { name: string; role: string; goal: string; style: VoiceStyle; behavior: Behavior }
export type CastEntry = { id: number; revision: number; character: Character }
export type Interaction = {
  actor: number
  target: number
  action: 'ask' | 'help' | 'press' | 'resist' | 'reconcile'
  priorTrust: number
  trust: number
  priorStress: number
  stress: number
}
export type DialogueScene = {
  controller?: 'model'
  setting?: string
  participants: { name: string; role: string; goal?: string; style?: VoiceStyle; behavior?: Behavior }[]
}
export type ArtCard = ArtFavorite['card'] & { accent: number; durationSecs: number }
export type DialogueSummary = {
  id: string
  seq: number
  topic: string
  names: string[]
  created: number
  updated: number
  count: number
  model: string
}
export type DialogueTurn = {
  delivery?: { style: VoiceStyle; length: 'short' | 'medium' | 'long' }
  context: { recent: number[]; recalled: number[]; interaction?: Interaction }
  number: number
  card: ArtCard
  cue?: string | null
  model: string
  at: number
  elapsedMs: number
  thinking: boolean
  fallback: boolean
  attempt: number
  policy: string
}
export type DialogueRecord = Pick<DialogueSummary, 'id' | 'topic' | 'created' | 'updated' | 'count'> & {
  scene: DialogueScene
  seed: number
  turns: DialogueTurn[]
  more: boolean
}
type ArtGeneration = {
  follow?: { context: string; question?: string; origin?: ArtCard; direction?: string }
  discovery?: { visited: string[]; avoid: string[] }
  seed: number
  index: number
  model: string
  recent: string[]
  trail?: ArtTrail
  dialogue?: { lines: string[]; cue?: string; scene?: DialogueScene; archiveId?: string }
  thinking?: boolean
  topic?: string
  attempt: number
}
type ArtResult = {
  record?: boolean
  question?: string
  card: ArtCard
  stride?: number
  trail?: ArtTrail
  preview?: string
  truncated?: boolean
  fallback?: boolean
}
export type DialogueRequest = ArtGeneration & Required<Pick<ArtGeneration, 'topic' | 'dialogue'>>
export type DialogueEvent =
  { stage: 'generating'; speaker: number } | { stage: 'fallback' } | { thinking: string; truncated: boolean }
export type DialogueResult = Omit<ArtResult, 'stride' | 'trail'> & { interaction?: Interaction }
export type Routes = {
  '/studio': [StudioRequest, StudioResponse]
  '/art/dialogues': [
    (
      | { action: 'characters' }
      | { action: 'saveCharacter'; id?: number; revision?: number; character: Character }
      | { action: 'deleteCharacter'; id: number; revision: number; confirm: true }
      | { action: 'simulate'; scene: DialogueScene }
      | { action: 'list'; before?: number; query?: string }
      | { action: 'read'; id: string; before?: number }
      | { action: 'remove'; id: string; confirm: true }
    ),
    (
      | { characters: CastEntry[] }
      | { savedCharacter: CastEntry }
      | { simulation: Interaction[] }
      | { items: DialogueSummary[]; more: boolean }
      | DialogueRecord
      | { removed: true }
    ),
  ]
  '/art/stream': [
    (
      | { action: 'card'; seed: number; index: number }
      | { action: 'generate'; request: ArtGeneration }
      | { action: 'collection'; topics: string[]; request: ArtGeneration }
      | { action: 'save' | 'record'; card: ArtCard }
    ),
    ArtResult | { saved: true; duplicate: boolean } | { added: boolean; index: number },
  ]
  '/art/favorites': [
    (
      | { action: 'list'; topic: string; query: string; before?: number }
      | { action: 'remove'; id: number; confirm: true }
    ),
    { items: ArtFavorite[]; topics: string[]; more: boolean } | { removed: true },
  ]
  '/receipt': [
    { requestId: string },
    { state: 'missing' | 'unconfirmed' } | { state: 'saved'; result: Receipt & { branch: string } },
  ]
  '/files': [
    Target &
      (
        | { action: 'list' | 'show'; name?: string }
        | { action: 'showDownloads' }
        | { action: 'chooseProgram'; turn: string }
        | { action: 'read'; name: string }
        | { action: 'open'; name: string; version: null }
        | {
            action: 'save'
            name: string
            source: string
            version: string | null
            confirm: true
            confirmHome?: string
          }
      ),
    { file?: WorkingFile; names?: string[]; path?: string },
  ]
  '/search': [{ query: string }, { hits: SearchHit[] }]
  '/catalog': [undefined, Catalog]
  '/sessions': [undefined, { chats: Summary[]; projects: Project[]; projectError?: boolean }]
  '/archive': [{ id: string; archived: boolean; revision: number }, { archived: boolean }]
  '/directions': [{ id: string; value: Directions | null }, {}]
  '/projects': [ProjectChange, { project?: Project }]
  '/tree/import': [TreeDocument | { action: 'saveTemporary'; turns: TemporaryTurn[] }, Target]
  '/tree/export': [{ id: string; view?: TreeView }, TreeDocument]
  '/graph': [{ id: string; withThoughts?: boolean }, GraphData]
  '/read': [Target & { fileTurn?: string }, Conversation & { activeFile?: Receipt['activeFile'] }]
  '/branch': [Target & Anchor & { question: string; variant?: true }, Conversation]
  '/rename': [Target & { title: string }, Conversation]
  '/note': [
    Target &
      (
        | (Anchor & { insight?: boolean; marker?: Marker; note?: string; parent?: string; text: string })
        | { note: string; text: string; marker?: Marker; insight?: boolean }
        | { note: string; underline: boolean }
        | { note: string; insight: boolean }
      ),
    Conversation,
  ]
  '/delete': [
    Target & {
      confirm: true
      note?: string
      cut?: BranchCut
      expected?: { revision: number; archived: boolean }
    },
    Conversation | { deleted: true },
  ]
  '/delete-turn': [
    Target & { confirm: true; turn: string; notes: string[]; last: boolean },
    Conversation | { deleted: true },
  ]
  '/title': [Target & { turn: string }, { title?: string }]
  '/theme': [{ theme: Theme }, { theme: Theme }]
  '/settings': [{ roots?: string[] }, Settings]
  '/memory': [undefined, Memory]
  '/load': [Policy & { id: string }, { model: Model }]
  '/start': [Policy, { model: Model }]
  '/release': [{ id: string; key: string; confirm: true }, unknown]
  '/guest': [{ action: 'status' | 'open' | 'close'; model?: string }, Invitation]
}
export function ownerApi(token: string, remote = false) {
  let turnProtocol = false
  let supportsThinking = false
  let editVariants: readonly string[] = []
  let supportsDraftProfiles = false
  let acceptsMedia = false
  let agentAvailable = false
  let tasks = false
  let remoteShape = false
  let listing = 0
  const ekza = !!ekzaTransport()
  const local = !remote && !ekza
  const reopen = nativeHost
    ? tr('Нажмите Enter в окне make kepos, чтобы открыть новую вкладку.')
    : ekza
      ? 'Проверьте доступность компьютера и откройте Kepos заново.'
      : remote
        ? viaCloudflare()
          ? 'Обновите вкладку для входа в Cloudflare Access. После перезапуска Kepos потребуется новый код.'
          : 'Проверьте Tailscale и обновите вкладку. Если сервер перезапущен, потребуется новый код.'
        : 'Снова откройте Kepos через Plasma или командой make kepos.'
  const request = transport(
    'X-Session',
    {
      400: 'Проверьте данные и обновите историю.',
      403: reopen,
      410: tr('История изменилась в другой вкладке. Откройте её заново.'),
      409: nativeHost
        ? tr('Модель занята или ветка изменилась. Откройте беседу заново.')
        : 'Модель занята в другой вкладке или в гостевом чате.',
      424: tr('Предыдущая модель недоступна. Выберите другую.'),
      429: tr('Удалите завершённые задания из журнала.'),
      502: tr('Запустите llama.cpp на порту 8080 или Ollama, затем нажмите ↻.'),
      412: 'В памяти уже есть другая модель. Выгрузите её или разрешите совместную загрузку, затем повторите действие.',
      422: nativeHost ? tr('Недостаточно места в контексте') : 'Беседа заполнена. Начните новую.',
    },
    reopen,
  )
  return {
    get supportsThinking() {
      return supportsThinking
    },
    get editVariants() {
      return editVariants
    },
    get supportsDraftProfiles() {
      return supportsDraftProfiles
    },
    tasks: taskClient(async (path, body, signal) => {
      if (!tasks) throw Error(tr('Задачи доступны только на локальном сервере владельца.'))
      return request(path, token, body, signal)
    }),
    voice: (path: '/voice/status' | '/voice', data: object, signal: AbortSignal) =>
      request(path, token, data, signal),
    async call<K extends keyof Routes>(
      path: K,
      ...args: Routes[K][0] extends undefined ? [] : [Routes[K][0], signal?: AbortSignal]
    ): Promise<Routes[K][1]> {
      const version = path === '/catalog' ? ++listing : undefined
      const body = nativeHost && path === '/sessions' ? { includeArchive: true } : args[0]
      const result = await (await request(path, token, body, args[1])).json()
      if (result.error && !(path === '/studio' && result.issue)) throw Error(result.error)
      if (path === '/catalog' && (!local || !supportsAgentCore(result.core))) delete result.core
      if (path === '/graph' && !local && !remoteShape) delete result.treeShape
      if (version === listing) {
        acceptsMedia = result.attachments?.version === 1
        supportsThinking = result.replyThinking === true
        const branch = ekza && result.agentScope === 'branch' && result.agentAvailable === true
        turnProtocol = result.turnProtocol === 1 && (local || branch)
        agentAvailable = turnProtocol && result.agentAvailable === true
        tasks = local && (nativeHost || agentAvailable) && result.ownerTasks === 1
        if (!local) {
          delete result.projectReview
          const remoteCore = result.remoteCore
          const native = remoteCore?.version === 1 && remoteCore.engine === 'rust'
          result.computer =
            ekza && native && typeof remoteCore.computer === 'string'
              ? remoteCore.computer.trim().slice(0, 80)
              : undefined
          result.artStream = ekza && native && remoteCore.art === 1
          remoteShape = native && remoteCore.treeShape === 1
          if (native && branch && turnProtocol) result.core = branchProfiles(remoteCore.branch)
          result.agentAvailable = agentAvailable
          delete result.ownerTasks
          if (!turnProtocol) delete result.turnProtocol
        }
        delete result.remoteCore
        editVariants = availableEdits(result.core)
        supportsDraftProfiles = result.core?.draftProfiles === true
      }
      return result
    },
    async dialogue(
      data: DialogueRequest,
      signal: AbortSignal,
      report: (event: DialogueEvent) => void,
    ): Promise<DialogueResult> {
      signal.throwIfAborted()
      const response = await request(
        '/art/stream',
        token,
        { action: 'generate', progress: true, request: data },
        signal,
      )
      // Only a completed stream can publish a line. Preview deltas belong to
      // one speaker and stop when the model retries without thinking.
      let speaker: number | undefined
      let fallback = false
      let result: DialogueResult | undefined
      const interrupted = () => Error(tr('Ответ прерван.'))
      for await (const event of readEvents(response)) {
        signal.throwIfAborted()
        if (result || !event || typeof event !== 'object') throw interrupted()
        if (typeof event.error === 'string' && Number.isInteger(event.status))
          throw new RequestError(event.status, event.error)
        if (speaker === undefined) {
          if (
            event.stage !== 'generating' ||
            !Number.isInteger(event.speaker) ||
            event.speaker < 0 ||
            event.speaker >= (data.dialogue.scene?.participants.length ?? 2)
          )
            throw interrupted()
          speaker = event.speaker
          report({ stage: 'generating', speaker: event.speaker })
        } else if (event.card) {
          const { preview, truncated } = event
          const { accent, body, title, topic, source, durationSecs } = event.card
          if (
            accent !== speaker ||
            typeof body !== 'string' ||
            typeof title !== 'string' ||
            typeof topic !== 'string' ||
            typeof source !== 'string' ||
            !Number.isFinite(durationSecs) ||
            (preview !== undefined && (!data.thinking || typeof preview !== 'string')) ||
            (truncated !== undefined && typeof truncated !== 'boolean') ||
            (event.fallback !== undefined && event.fallback !== fallback)
          )
            throw interrupted()
          // Keep the durable card free of any auxiliary provider fields.
          result = { card: { accent, body, title, topic, source, durationSecs } }
          if (event.interaction) result.interaction = event.interaction
          if (preview !== undefined) result.preview = preview
          if (truncated !== undefined) result.truncated = truncated
          if (event.fallback !== undefined) result.fallback = fallback
        } else if (data.thinking && !fallback && event.stage === 'fallback') {
          fallback = true
          report({ stage: 'fallback' })
        } else if (
          data.thinking &&
          !fallback &&
          typeof event.thinking === 'string' &&
          typeof event.truncated === 'boolean'
        ) {
          report({ thinking: event.thinking, truncated: event.truncated })
        } else throw interrupted()
      }
      signal.throwIfAborted()
      if (!result) throw interrupted()
      return result
    },
    async reflect(
      data: Policy & { id: string; model: string },
      signal: AbortSignal,
      report?: (progress: ReflectionProgress) => void,
    ): Promise<{ topics: Topic[] }> {
      const response = await request('/reflect', token, report ? { ...data, progress: true } : data, signal)
      for await (const event of readEvents(response, true)) {
        if (event.error) throw Error(event.error)
        if (event.progress) report?.(event.progress)
        if (Array.isArray(event.topics)) return { topics: event.topics }
      }
      throw Error(tr('Рефлексия прервана. Обновите историю и повторите попытку.'))
    },
    async ideas(data: IdeaRequest, signal: AbortSignal): Promise<{ ideas: Idea[] }> {
      const result = await (await request('/ideas', token, data, signal)).json()
      if (result.error) throw Error(result.error)
      return result
    },
    temporary: (
      data: Policy & {
        question: string
        model: string
        replyLength: ReplyLength
        turns: { question: string; answer: string }[]
      },
      signal: AbortSignal,
    ) => request('/temporary', token, data, signal),
    continueAnswer: (
      data: Target & {
        budget?: GenerationBudget
        requestId: string
        path: string[]
        answer: string
        power: PowerMode
        replyLength: ReplyLength
      },
      signal: AbortSignal,
    ) => request('/continue', token, data, signal),
    async send(data: SendRequest, signal: AbortSignal) {
      if (data.protocol === 1) {
        // Never retry on the legacy route. Older hosts default to automatic tools.
        if (ekza && (!agentAvailable || data.selection.mode !== 'agent' || !ekzaTransport()))
          throw Error(tr('На этом компьютере удалённый агент недоступен. Проверьте подключение к Ekza.'))
        if (!turnProtocol)
          throw Error(tr('Обновите локальный сервер Kepos и откройте новую вкладку. Запрос не отправлен.'))
        if (data.selection.mode === 'agent' && !agentAvailable)
          throw Error(tr('Агент недоступен. Выберите «Чат».'))
        return request('/turn', token, data, signal)
      }
      if (data.attachment && !acceptsMedia) throw Error(tr('Обновите сервер Kepos для отправки вложений.'))
      try {
        return await request('/send', token, data, signal)
      } catch (error) {
        if (nativeHost && data.attachment && error instanceof RequestError && error.status === 415)
          throw Error(tr('Выберите модель Ollama с поддержкой изображений.'))
        throw error
      }
    },
  }
}
export type VoiceRequest = ReturnType<typeof ownerApi>['voice']
export type OwnerApi = Omit<
  ReturnType<typeof ownerApi>,
  | 'temporary'
  | 'dialogue'
  | 'voice'
  | 'tasks'
  | 'supportsThinking'
  | 'editVariants'
  | 'supportsDraftProfiles'
  | 'continueAnswer'
> & {
  dialogue?: ReturnType<typeof ownerApi>['dialogue']
  continueAnswer?: ReturnType<typeof ownerApi>['continueAnswer']
  readonly supportsThinking?: boolean
  readonly editVariants?: readonly string[]
  readonly supportsDraftProfiles?: boolean
}
