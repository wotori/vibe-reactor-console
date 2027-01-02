import { DeleteTurnButton } from './DeleteTurnButton'
import { tr, useLanguage } from '../i18n'
import { Usage, LiveUsage } from '../components/Energy'
import { createContext, useContext, memo, useRef, useState } from 'react'
import type { Anchor } from '../api/owner'
import { canContinue, type Pending, type Threads } from '../state/threads'
import { CopyAnswer } from '../components/CopyAnswer'
import { CopyLink } from './Bookmarks'
import { Thinking } from './Thinking'
import { Markdown, Streaming } from '../markdown/Markdown'
import type { Actions } from './Editor'
import { actionIntent } from '../../../client/action-intent.mjs'
import { ExecutionBadge } from './ExecutionBadge'

export const RunLink = createContext<((turn: string) => React.ReactNode) | undefined>(undefined)
function ShowRun({ turn }: { turn: string }) {
  const link = useContext(RunLink)
  return link?.(turn) ?? null
}
type Props = {
  insights?: Anchor[]
  turn: Pending
  index: number
  actions: Actions
  trace?: Pending['trace']
  continueAnswer?: Threads['continueAnswer']
}

// Only a site receipt gets a source footer. Display the full destination
// verbatim and never turn arbitrary model-authored Markdown into links.
function SiteAnswer({ text }: { text: string }) {
  const marker = '\n\n**Просмотренные страницы**\n'
  const at = text.lastIndexOf(marker)
  if (at < 0) return <Markdown text={text} />
  const lines = text.slice(at + marker.length).split('\n')
  const partial = lines.at(-1) === 'Часть страниц не удалось прочитать.'
  if (partial) lines.pop()
  const urls = lines.map((row) => row.slice(4))
  if (
    !urls.length ||
    urls.length > 5 ||
    !urls.every(
      (url, i) =>
        lines[i] === '[' + (i + 1) + '] ' + url &&
        /^https?:\/\/[a-z0-9.-]+\/[^\s\\?#]*$/.test(url) &&
        URL.canParse(url),
    )
  )
    return <Markdown text={text} />
  return (
    <>
      <Markdown text={text.slice(0, at)} />
      <div className="site-sources">
        <strong>{tr('Просмотренные страницы')}</strong>
        {urls.map((url, i) => (
          <a key={i} href={url} target="_blank" rel="noopener noreferrer">
            {'[' + (i + 1) + '] ' + url}
          </a>
        ))}
        {partial && <span>{tr('Часть страниц не удалось прочитать.')}</span>}
      </div>
    </>
  )
}

function ProgramPicker({ program }: { program: NonNullable<Actions['program']> }) {
  const [waiting, setWaiting] = useState(false)
  return (
    <div className="program-picker">
      <span>
        {tr('Выберите') + ' '}
        <code>{program.name}</code>
        {' ' + tr('на компьютере. Агент сможет читать и менять этот файл в этой ветке до перезапуска Kepos.')}
      </span>
      <button
        type="button"
        disabled={waiting}
        onClick={() => {
          setWaiting(true)
          void program.open().finally(() => setWaiting(false))
        }}
      >
        {waiting ? tr('Выберите файл…') : tr('Подключить файл')}
      </button>
    </div>
  )
}

function ExecutionActions({ turn, actions }: Pick<Props, 'turn' | 'actions'>) {
  const { execution, question } = turn
  const { onTransfer } = actions
  if (!onTransfer || !execution || !turn.model || turn.id === 'unsaved') return null
  if (execution.mode === 'chat' && actionIntent(question))
    return (
      <button type="button" className="minor" onClick={() => onTransfer(question, 'agent')}>
        {tr('Перенести в Агент')}
      </button>
    )
  // Only open the fixed downloads directory. Never pass an answer-derived path to the host.
  if (
    execution.operation === 'site' &&
    execution.outcome === 'completed' &&
    turn.answer.startsWith('**Файл скачан**') &&
    actions.showDownloads
  )
    return (
      <button type="button" className="minor" onClick={actions.showDownloads}>
        {tr('Показать загрузки')}
      </button>
    )
  if (execution.outcome === 'needs_input')
    return (
      <div className="execution-actions">
        {actions.program?.turn === turn.id && <ProgramPicker program={actions.program} />}
        <button type="button" className="minor" onClick={() => onTransfer(question, 'agent')}>
          {tr('Уточнить')}
        </button>
        <button type="button" className="minor" onClick={() => onTransfer(question, 'chat')}>
          {tr('Обсудить в чате')}
        </button>
      </div>
    )
  if (execution.outcome !== 'failed') return null
  return (
    <button type="button" className="minor" onClick={() => onTransfer(question, execution.mode)}>
      {tr('Вернуть запрос в поле ввода')}
    </button>
  )
}

function Message({
  turn,
  index,
  actions,
  side,
  insights,
  trace,
  continueAnswer,
}: Props & { side: Anchor['side'] }) {
  const host = useRef<HTMLDivElement>(null)
  const user = side === 'question'
  const stars = insights?.filter((n) => n.side === side)
  const label = user
    ? (turn.model === '' ? tr('ИМПОРТ') + '  ' : tr('ВОПРОС') + '  ') + String(index + 1).padStart(2, '0')
    : turn.model === 'llama'
      ? 'LLAMA.CPP'
      : turn.model?.replace(/^llama:[a-f0-9]{24}:/, 'LLAMA.CPP · ').replace('ollama:', 'OLLAMA · ') ||
        tr('ОТВЕТ ИЗ ФАЙЛА')
  function anchor(): Anchor {
    const text = host.current!.textContent
    return {
      at: turn.id,
      side,
      start: text.length - text.trimStart().length,
      quote: text.trim().slice(0, 500),
    }
  }
  return (
    <article className={user ? 'user' : 'answer'} data-index={index} data-at-branch={turn.branch}>
      <div className="wrap">
        <div className="meta">
          <small title={label}>
            {stars?.length ? (
              <span
                className="insight-star"
                title={tr('Инсайтов ·') + ' ' + stars.length}
                aria-label={tr('Инсайт')}
              >
                ★
              </span>
            ) : null}
            {user || !turn.model ? (
              label
            ) : (
              <>
                <b>{tr('ОТВЕТ')}</b>
                <ExecutionBadge
                  execution={turn.execution}
                  mode={turn.id === 'pending' || turn.id === 'unsaved' ? turn.mode : undefined}
                />
                <span className="answer-model">{label}</span>
              </>
            )}
          </small>
          <CopyLink turn={turn.id} side={side} />
          <button
            className="minor"
            disabled={turn.id === 'unsaved'}
            onClick={() => actions.annotate(anchor())}
          >
            {tr('＋ Заметка')}
          </button>
          <button className="minor" disabled={turn.id === 'unsaved'} onClick={() => actions.fork(anchor())}>
            {tr('⑂ Ветка')}
          </button>
          {user && turn.id !== 'pending' && turn.id !== 'unsaved' && (
            <DeleteTurnButton onClick={() => actions.removeTurn(turn.id)} />
          )}
        </div>
        <div ref={host} className="content" data-at={turn.id} data-side={side}>
          {user ? (
            turn.question
          ) : turn.preparing ? (
            <>
              <span className="stream-wait" role="status" aria-label={tr('Проверяю модель…')} />
              <span className="stream-caret" aria-hidden="true" />
            </>
          ) : turn.stream ? (
            <Streaming answer={turn.stream} />
          ) : turn.execution?.operation === 'site' && turn.execution.outcome === 'completed' ? (
            <SiteAnswer text={turn.answer} />
          ) : (
            <Markdown text={turn.answer} />
          )}
        </div>
        {!user && <Thinking stream={turn.stream} trace={trace ?? turn.trace} />}
        {!user && !turn.stream && <ExecutionActions turn={turn} actions={actions} />}
        {!user && (turn.stream ? <LiveUsage stream={turn.stream} /> : <Usage data={turn.energy} />)}
        {!user && !turn.stream && continueAnswer && canContinue(turn) && (
          <button
            type="button"
            className="minor"
            title={tr('Ещё один вызов исходной модели с текущим лимитом ответа')}
            onClick={() => void continueAnswer(turn)}
          >
            {tr('Продолжить ответ')}
          </button>
        )}
        {!user && !turn.stream && <ShowRun turn={turn.id} />}
        {!user && !turn.stream && turn.id !== 'unsaved' && turn.answer && <CopyAnswer text={turn.answer} />}
      </div>
    </article>
  )
}

export const Exchange = memo(function Exchange(props: Props) {
  useLanguage()
  return (
    <>
      <Message {...props} side="question" />
      <Message {...props} side="answer" />
    </>
  )
})
