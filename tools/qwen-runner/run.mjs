import {downloadList,listTask,listStep,covered} from './queue.mjs'
import {download,intact,ensureFolder} from './files.mjs'
import {show,watch,syncWindow} from './monitor.mjs'
import {appendFileSync,readFileSync,writeFileSync,renameSync,mkdirSync,unlinkSync,existsSync,statSync,openSync,closeSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {homedir} from 'node:os'
import {join,resolve} from 'node:path'
import {spawnSync} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
import {Model,ready} from './model.mjs'
import {Reader} from './browser.mjs'
import {ask} from './dialog.mjs'
import {migrate,resolveDecision,recover} from './policy.mjs'
import {initial,digest} from './engine.mjs'
import {startInbox,nextHint,clearDelivered} from './hints.mjs'
import {prepare,workflow,version,confirmed,receipt} from './workflow.mjs'

process.umask(0o077)
const args=process.argv.slice(2)
const file=resolve(args.find(x=>!x.startsWith('--'))||join(homedir(),'Desktop/task.txt'))
const root=join(homedir(),'Library/Application Support/QwenRunner',digest(file).slice(0,20))
const lock=join(root,'running.pid')
const status=join(root,'status.json')
const state=join(root,'checkpoint.json')
const result=join(root,'result.txt')
const partial=join(root,'partial.txt')
const proof=join(root,'verification.txt')
const journal=join(root,'progress.jsonl')
const downloads=join(root,'downloads')
const control=randomBytes(16).toString('hex')
const pauseRequest=join(root,'pause-'+control)
const reader=new Reader(report)
const workers=[reader]
const transfers=new Map()
let lastProgress=0
function transferProgress(index,pos,total){
  if(total)transfers.set(index,{pos,total})
  else transfers.delete(index)
  if(Date.now()-lastProgress>=4000 && !workers.some(w=>w.verificationOrigin)){
    lastProgress=Date.now()
    report('running')
  }
}
reader.download=(state,url,parts,index=0,inspect=false,solo=false)=>{
  const worker=workers[index]??=new Reader(report)
  worker.transferProgress=(pos,total)=>transferProgress(index,pos,total)
  return download(downloads,state,url,worker,parts,model,inspect,solo)
}
reader.checkFiles=state=>intact(downloads,state.files)
const model=new Model()
let locked=false, s, key, stopWatching
const statuses=['starting','planning','verifying','confirming','revising','running','review','rethinking','checking','waiting_site','captcha','incomplete','question','paused','completed','waiting_model','model_retry','dialog_error','failed','already_running','input_error','not_started']
function report(name) {
  const publicData={status:statuses.includes(name)?name:'failed',step:s?.step||0}
  if(locked) atomic(status,JSON.stringify({...publicData,
    control,inbox:s?.hints?.inbox,hintStep:s?.hints?.step,hintDecision:s?.hints?.decision,
    hintCount:s?.hints?.count,
    target:s?.requireFiles?s.downloadPlan?.minimum:undefined,
    loadedMiB:transfers.size?Math.floor([...transfers.values()].reduce((n,t)=>n+t.pos,0)/1048576):undefined,
    totalMiB:transfers.size?Math.ceil([...transfers.values()].reduce((n,t)=>n+t.total,0)/1048576):undefined,
    activity:reader.activity||undefined}))
  console.log(JSON.stringify(publicData))
}
function atomic(path,text) {
  const tmp=path+'.'+process.pid+'.tmp'
  writeFileSync(tmp,text,{mode:0o600,flag:'wx'})
  renameSync(tmp,path)
}
function checkpoint(name) {
  atomic(state,JSON.stringify({key,s}))
  if(s.lastTool==='hint') clearDelivered(root,s.hints)
  if(s.workflow===version){
    const row={time:new Date().toISOString(),step:s.step,status:name,action:s.lastTool||'',error:s.toolError||'',
      sources:s.sourceIndex||0,files:s.files?.length||0,criteria:s.plans?.length||0,checks:s.confirmations?.length||0,changes:s.metrics?.changes||0}
    appendFileSync(journal,JSON.stringify(row)+'\n',{mode:0o600})
  }
  report(name)
}
function running() {
  try{
    const pid=Number(readFileSync(lock,'utf8'))
    if(!Number.isSafeInteger(pid)||pid<2) return true
    process.kill(pid,0)
    return true
  }catch(e){return e.code==='EPERM'}
}
function acquire() {
  mkdirSync(root,{recursive:true,mode:0o700})
  if(existsSync(lock)) {
    if(running()) return false
    unlinkSync(lock)
  }
  const fd=openSync(lock,'wx',0o600)
  locked=true
  writeFileSync(fd,String(process.pid))
  closeSync(fd)
  return true
}
function release(){
  if(locked) {
    locked=false
    try { unlinkSync(lock) } catch {}
  }
}
process.on('exit',release)
let stopping=false
function pause() {
  if(stopping) return
  stopping=true
  // The last committed step remains resumable even during a pending request.
  if(locked) report('paused')
  process.exit(0)
}
for(const sig of ['SIGINT','SIGTERM','SIGHUP']) process.once(sig,pause)
process.on('uncaughtException',()=>{report('failed');process.exit(1)})
process.on('unhandledRejection',()=>{report('failed');process.exit(1)})
async function main() {
  if(args.includes('--watch')) return watch(root,running)
  if(args.includes('--hide')) {show(root,false);console.log('Наблюдение выключено. Задача продолжает работать.');return}
  if(args.includes('--visible')) show(root,true)
  if(args.includes('--status')) {
    if(!existsSync(status)) return report('not_started')
    const data=JSON.parse(readFileSync(status,'utf8'))
    s={step:Number(data.step)||0}
    return report(!running() && ['starting','planning','verifying','confirming','revising','running','review','rethinking','checking','waiting_site','captcha','question','waiting_model','model_retry'].includes(data.status)?'paused':data.status)
  }
  if(args.includes('--downloads')){
    ensureFolder(downloads)
    spawnSync('/usr/bin/open',[downloads],{stdio:'ignore'})
    return
  }
  if(args.includes('--proof')){
    if(existsSync(proof)) spawnSync('/usr/bin/open',['-t',proof],{stdio:'ignore'})
    else console.log('Подтверждения пока нет.')
    return
  }
  if(args.includes('--progress')){
    if(existsSync(journal)) spawnSync('/usr/bin/open',['-t',journal],{stdio:'ignore'})
    else console.log('Записей пока нет.')
    return
  }
  if(args.includes('--validate')){
    if(!existsSync(state)||!existsSync(proof)||!existsSync(result)) return report('incomplete')
    const saved=JSON.parse(readFileSync(state,'utf8'))
    s=saved.s
    const input=readFileSync(file,'utf8').trim()
    const targets=downloadList(input)
    const ok=(!targets||covered(targets,s.files)) && s.finished && s.workflow===version && saved.key===digest(input) &&
      confirmed(s,s.plans.length) && intact(downloads,s.files) && readFileSync(result,'utf8')===s.draft+'\n' && readFileSync(proof,'utf8')===receipt(s)
    return report(ok?'completed':'incomplete')
  }
  if(args.includes('--show')){
    if(existsSync(result)) spawnSync('/usr/bin/open',['-t',result],{stdio:'ignore'})
    else if(existsSync(partial)) spawnSync('/usr/bin/open',['-t',partial],{stdio:'ignore'})
    else console.log('Готового результата пока нет.')
    return
  }
  if(!acquire()) return report('already_running')
  const pauseTimer=setInterval(()=>{
    if(!existsSync(pauseRequest)) return
    try {unlinkSync(pauseRequest)} catch {}
    pause()
  },250)
  pauseTimer.unref()
  let text,urls
  try {
    if(!statSync(file).isFile()) throw Error()
    text=readFileSync(file,'utf8').trim()
    urls=downloadList(text)
    if(!text||urls&&args.includes('--offline')) throw Error()
  }catch {report('input_error'); return 1}
  key=digest(text)
  const saved=existsSync(state)?JSON.parse(readFileSync(state,'utf8')):null
  if(saved?.key===key&&!args.includes('--new')) {
    s=saved.s
    if(s.finished && urls && (!covered(urls,s.files)||!reader.checkFiles(s))) {
      s={...initial(),files:s.files||[],step:s.step}
      for(const f of [result,proof])if(existsSync(f))renameSync(f,f+'.'+Date.now())
    }
    if(s.finished && (!args.includes('--require-files')||s.requireFiles) && s.workflow===version && confirmed(s,s.plans.length)) {
      if(!existsSync(result)) atomic(result,s.draft+'\n')
      if(!existsSync(proof)) atomic(proof,receipt(s))
      const verified=(!urls||covered(urls,s.files))&&reader.checkFiles(s)&&readFileSync(result,'utf8')===s.draft+'\n'&&readFileSync(proof,'utf8')===receipt(s)
      return report(verified?'completed':'incomplete')
    }
    if(s.finished) {
      s={...initial(),step:s.step,draft:s.draft,review:true}
      if(existsSync(result)) renameSync(result,result+'.'+Date.now())
    }
  }else {
    const suffix='.'+Date.now()
    if(existsSync(result)) renameSync(result,result+suffix)
    for(const f of [journal,proof]) if(existsSync(f)) renameSync(f,f+suffix)
    if(existsSync(partial)) renameSync(partial,partial+suffix)
    if(saved) renameSync(state,state+suffix)
    s=initial()
  }
  // A resumed offline task stays offline unless the user explicitly starts over.
  if(args.includes('--offline')) s.offline=true
  if(urls && s.queue) {
    // Resume explicitly picks up items the model deferred for later.
    for(const [index,url] of urls.entries()){
      // An updated runner may recognize an archive the previous build rejected.
      if(s.queue.failures?.[url]==='file_type' && s.queue.archiveRevision!==2){
        delete s.queue.attempts[url]
        delete s.queue.failures[url]
      }
      if(s.queue.decisions?.findLast(d=>d.index===index)?.action==='defer'){
        delete s.queue.attempts[url]
        if(s.queue.failures)delete s.queue.failures[url]
      }
    }
    s.queue.archiveRevision=2
  }
  if(urls && s.files?.length) {
    // Restore only intact items from this task's own checkpoint.
    s.files=s.files.filter(f=>urls.includes(f.url)&&intact(downloads,[f]))
    if(!covered(urls,s.files))s.review=false
  }
  if(args.includes('--require-files')&&!s.requireFiles) {
    s.requireFiles=true
    s.downloadPlan=null
    s.review=false
    s.audit=null
    s.confirmations=[]
    s.verdict=null
    s.candidate=null
    s.mustDeliver=false
    s.recovery=''
    s.recent=[]
    s.stale=0
    s.idleSteps=0
    s.sinceCoach=0
    s.obstacle=''
  }
  migrate(s)
  startInbox(root,s)
  if(s.limitation) {
    recover(s,'Reassess this unresolved limitation using a fresh method: '+s.limitation)
    s.limitation=''
  }
  checkpoint('starting')
  stopWatching=syncWindow(root,reader,()=>s?.page)
  let parts, errors=0, started=false
  while(true) {
    if(s.pending){
      checkpoint('question')
      let reply
      try {reply=await ask(s.pending)} catch {report('dialog_error'); return 1}
      if(!resolveDecision(s,reply)) return report('paused')
      checkpoint('running')
    }
    if(!parts) {
      if(!await ready()){
        const start=process.env.QWEN_START_COMMAND||join(homedir(),'Library/Application Support/QwenRunner/start.command')
        if(!started&&args.includes('--start')&&start&&existsSync(start)) {
          started=true
          spawnSync('/usr/bin/open',[start],{stdio:'ignore'})
        }
        report('waiting_model')
        await delay(5000)
        continue
      }
    }
    let phase
    try {
      if(!parts) {
        await model.initialize()
        parts=await model.parts(urls?listTask(urls):text)
        const layout=digest(JSON.stringify(parts.map(p=>p.length)))
        if(s.workflow===version && s.layout!==layout){
          s.workflow=0
          s.seen=[0]
          s.part=0
          s.verdict=null
        }
        s.layout=layout
        if(s.part>=parts.length) {s.part=0;s.seen=[0]}
      }
      const hint=nextHint(root,s.hints)
      if(urls && (!hint||!s.queue) && !s.review) {
        prepare(s)
        phase=await listStep(s,urls,model,reader,checkpoint,()=>!!nextHint(root,s.hints))
        if(phase==='checkpointed'){errors=0;continue}
      }
      if(!phase) phase=await workflow(s,parts,model,reader,hint)
      // A suggestion may have arrived during the final model request.
      if((phase==='completed'||phase==='incomplete') && nextHint(root,s.hints)) {
        s.limitation=''
        phase='rethinking'
      }
      reader.activity=null
      errors=0
    } catch(e) {
      errors++
      s.toolError=['too_long','invalid','audit_context','wrong_model','context','api_400','api_500','api_503'].includes(e.message)?e.message:'runtime'
      if(e.message==='too_long') {
        s.feedback='Your output was too long. Keep memory under 80 words. Split the answer using write, under 300 words per step.'
        s.memory=s.memory.slice(-600)
      } else {
        parts=null
      }
      if(errors%4===0) {
        recover(s,'Technical failure. Use short JSON, a concise memory and smaller steps. Reassess the last obstacle.')
        if(!await ready()) started=false
      }
      checkpoint('model_retry')
      await delay(1000*Math.min(60,2**Math.min(6,errors-1)))
      continue
    }
    if(phase==='incomplete') {
      atomic(partial,'Задача не завершена.\n\n'+s.limitation+'\n\n'+s.draft+'\n')
      checkpoint(phase)
      return
    }
    if(phase==='completed') {
      if(!confirmed(s,parts.length)||!reader.checkFiles(s)||(urls&&!covered(urls,s.files))) throw Error('unconfirmed')
      atomic(proof,receipt(s))
      atomic(result,s.draft+'\n')
      const {step,draft,plans,confirmations,verdict,metrics,lastTool,files,sourceIndex,requireFiles,downloadPlan,hints,queue}=s
      s={step,draft,plans,confirmations,verdict,metrics,lastTool,files,sourceIndex,requireFiles,downloadPlan,hints,queue,workflow:version,finished:true}
      checkpoint('completed')
      return
    }
    checkpoint(phase)
  }
}
let code=0
try {code=await main()||0} catch {report('failed');code=1}
finally {
  stopWatching?.()
  await Promise.race([Promise.allSettled(workers.map(w=>w.close())),delay(4000)])
}
process.exit(code)
