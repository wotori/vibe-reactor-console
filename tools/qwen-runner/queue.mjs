import {catalogPage} from './catalog.mjs'
import {gamePage} from './delayed.mjs'
import {failureCode} from './files.mjs'

// This opt-in format is parsed only from the original, local task. A page,
// suggestion or model response cannot add targets to a job.
export function downloadList(text) {
  const [command,...lines]=text.split(/\r?\n/)
  if(command!=='@download-list')return null
  const urls=[...new Set(lines.map(x=>x.trim()).filter(Boolean))]
  if(!urls.length || urls.length>128 || urls.some(u=>u.length>512||!(gamePage(u)||catalogPage(u))))throw Error('input_error')
  return urls
}
export function listTask(urls) {
  return 'Скачай по одному файлу с каждой из '+urls.length+' уникальных страниц в переданном списке через download. Дождись таймеров. Не распаковывай и не запускай. Сообщи только итоговое количество проверенных файлов. Полный список приложит инструмент.'
}
export function covered(urls,files=[]) {
  return files.length===urls.length && new Set(files.map(f=>f.sha)).size===urls.length &&
    urls.every(url=>files.some(f=>f.url===url))
}

export async function listStep(s,urls,model,browser,save,interrupted) {
  if(s.offline)throw Error('protected')
  const pending=urls.filter(u=>!s.files?.some(f=>f.url===u))
  s.toolError=null
  if(!s.queue||!s.plans.length) {
    const choice=await model.structured(
      'You are the local agent. Choose download to run the exact user-supplied list of public file pages using the visible download control and any timer. Files stay unopened. Never bypass restrictions. Choose decline for unsafe requests. Give a brief public status in Russian.',
      [['Task',listTask(urls)],['Hosts and sample URLs',urls.slice(0,3).join('\n')]],
      {action:['download','decline'],status:null},250)
    s.lastTool='plan'
    s.step++
    if(choice.action!=='download'){
      s.limitation=choice.status||'Загрузка не начата'
      return 'incomplete'
    }
    s.plans=[{proof:'files',criteria:listTask(urls),next:choice.status}]
    s.requireFiles=true
    s.downloadPlan={minimum:urls.length,targets:listTask(urls)}
    s.queue??={attempts:{},archiveRevision:2}
    return 'planning'
  }
  if(!pending.length) {
    if(!covered(urls,s.files)) {
      s.limitation='Не удалось сопоставить файлы со списком.'
      return 'incomplete'
    }
    s.mode='files'
    s.feedback='All '+urls.length+' requested URLs have distinct saved files. Give the total with done. A separate receipt includes the complete list.'
    s.mustDeliver=true
    return null
  }
  const attempts=s.queue.attempts
  const fresh=pending.filter(url=>!attempts[url]&&!s.queue.failures?.[url])
  const ready=fresh.length?fresh:pending.filter(url=>(attempts[url]||0)<3)
  ready.sort((a,b)=>(attempts[a]||0)-(attempts[b]||0))
  if(!ready.length){
    const missing=pending.map(url=>url+' · '+(s.queue.failures?.[url]||'deferred'))
    s.limitation='Сохранено '+(s.files?.length||0)+' из '+urls.length+'. Не получено:\n'+missing.join('\n')
    s.queue.attempts={}
    s.queue.decisions=(s.queue.decisions||[]).slice(-256)
    return 'incomplete'
  }
  const recovering=!fresh.length
  const failures=s.queue.failures??={}
  const decisions=s.queue.decisions??=[]
  if(recovering) {
    // Let the model choose independently for each failed row. The choices
    // cannot change the target, raise quotas or retry an access denial.
    const group=ready.splice(0,6)
    ready.length=0
    browser.activity='model'
    browser.report?.('rethinking')
    const choices=Object.fromEntries(group.map((_,i)=>['item'+i,['inspect','retry','defer']]))
    const result=await model.structured(
      'You control a download queue. Choose the next action for each failed item. inspect reopens the public page and examines available attachments before selecting a download. retry repeats the normal transfer with a fresh request. defer leaves an unresolved row for later. Use the error, source, previous actions and any user suggestion. Never bypass restrictions. No reasoning text.',
      [['Unresolved items',group.map((url,i)=>['item'+i,url,failures[url]||'unavailable',attempts[url],decisions.filter(d=>d.index===urls.indexOf(url)).map(d=>d.action)].join(' ')).join('\n')],['User guidance',s.focus,220]],choices,200)
    group.forEach((url,i)=>{
      const action=result['item'+i]
      decisions.push({index:urls.indexOf(url),error:failures[url]||'unavailable',action})
      s.step++
      s.lastTool=action
      if(action==='defer')attempts[url]=3
      else ready.push(url)
      save?.('rethinking')
    })
    if(!ready.length)return save?'checkpointed':'rethinking'
  }
  browser.activity='download'
  browser.report?.('running')
  // Keep interactive navigation in a single visible window. When hidden,
  // overlap independent timers, with a checkpoint after every settled item.
  let stop=false
  async function worker(index) {
    while(ready.length && !stop) {
      const url=ready.shift()
      let error=null
      try {
        const inspect=recovering && decisions.findLast(d=>d.index===urls.indexOf(url))?.action==='inspect'
        await browser.download(s,url,[url],index,!!inspect,width===1)
        delete failures[url]
        delete attempts[url]
      }catch(e) {
        error=failureCode(e)
        failures[url]=error
        const terminal=['challenge','file_access','protected','file_tls','file_missing','file_type','duplicate','file_storage','file_size'].includes(error)
        attempts[url]=terminal?3:(attempts[url]||0)+1
        s.metrics.errors++
        if(['challenge','file_access','file_storage'].includes(error))stop=true
      }
      s.step++
      s.lastTool='download'
      s.toolError=error
      if(!save)return
      save('running')
      if(browser.visible||interrupted?.())stop=true
    }
  }
  const width=browser.visible||!save?1:Math.min(3,ready.length)
  await Promise.all(Array.from({length:width},(_,i)=>worker(i)))
  return save?'checkpointed':'running'
}
