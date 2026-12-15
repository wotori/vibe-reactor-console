// The model can propose a boundary. It can never authorize or perform a sensitive operation.
export const categories=Object.freeze({
  account:'Вход в аккаунт или изменение прав доступа',
  money:'Платёж или финансовое обязательство',
  publication:'Публикация, отправка сообщения или раскрытие личных данных',
  destructive:'Удаление, перезапись данных или форматирование носителя',
  system:'Изменение системных параметров или установка программы'
})
const web=['search','open','follow','links','read']
const local=['task','write','draft','clear','done','replace','sources']
export function choicesFor(s) {
  if(s.review) return ['accept','revise']
  if(s.candidate) return ['alternative',...Object.keys(categories)]
  const choices=s.offline?[...local]:[...web,...local]
  if(s.queue && s.mustDeliver)return ['done','replace']
  if(!s.offline && s.plans?.some(x=>x.proof==='files')){
    choices.push('download','files')
    if(s.page && s.page.status<400){
      choices.push('wait')
      if(s.page.buttons?.length)choices.push('click')
    }
  }
  if(!s.recovery) choices.push('rethink')
  else choices.push('infer')
  if(!s.skipSensitive) choices.push('sensitive')
  if(s.recovery && s.strategies>=3) choices.push('incomplete')
  if(!s.workflow) return choices
  if(s.requireFiles && !s.offline && s.downloadPlan && (s.files?.length||0)<s.downloadPlan.minimum){
    const acquisition=['open','search','download','click','wait','sensitive','incomplete']
    if(s.page?.links?.length) acquisition.push('follow')
    if((s.stale||0)<2 && (s.idleSteps||0)<3 && s.page) acquisition.push('links','read')
    return choices.filter(a=>acquisition.includes(a))
  }
  return choices.filter(a=>{
    if(a==='task' && s.plans?.length===1) return false
    if(['draft','clear'].includes(a) && !s.draft) return false
    if(a==='sources' && !s.sources?.length) return false
    if(['read','links','follow'].includes(a) && !s.page) return false
    if(['links','follow'].includes(a) && !s.page?.links?.length) return false
    if(s.mustDeliver && !['write','replace','done','sensitive','incomplete','rethink'].includes(a)) return false
    if(s.stale>=3 && ['files','sources','read','links','draft','task','infer','rethink'].includes(a)) return false
    return true
  })
}

export function recover(s,reason) {
  s.pending=null
  s.candidate=null
  s.review=false
  s.stuck=0
  s.revisions=0
  s.strategies=(s.strategies||0)+1
  const methods=[
    'Resolve the question from task details or prior evidence. For a reversible preference use a reasonable default. Verify uncertain facts.',
    'Look for a different primary source or a different method. Break the problem into smaller verifiable parts.',
    'Check assumptions, cross-check previous evidence, then solve the remaining part by a different route.'
  ]
  s.recovery=reason.slice(0,800)
  s.feedback=methods[(s.strategies-1)%methods.length]
}
export function migrate(s) {
  s.strategies??=0
  s.recovery??=''
  s.skipSensitive??=false
  // Earlier versions saved ordinary questions as strings. Never turn them into user replies.
  if(typeof s.pending==='string') recover(s,s.pending)
  if(s.pending&&!Object.hasOwn(categories,s.pending.kind)) recover(s,'Reassess the previous blocker.')
}
export function resolveDecision(s,decision) {
  if(!s.pending||!Object.hasOwn(categories,s.pending.kind)||decision!=='continue') return false
  s.skipSensitive=true
  recover(s,'The user chose to proceed WITHOUT sensitive actions. No authorization or manual completion is implied.')
  return true
}
export function phaseOf(s) {
  if(s.pending) return 'question'
  if(s.candidate) return 'checking'
  if(s.review) return 'review'
  if(s.recovery) return 'rethinking'
  return 'running'
}
