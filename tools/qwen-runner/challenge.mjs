import {spawn} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'

// Execute in an individual frame. No text or input values leave the page.
export function challengePresent(mode='manual') {
  const shown=el=>{
    const rect=el.getBoundingClientRect()
    if(rect.width<10||rect.height<10||rect.bottom<=0||rect.right<=0||rect.left>=innerWidth||rect.top>=innerHeight) return false
    for(let p=el;p;p=p.parentElement){
      const style=getComputedStyle(p)
      if(p.hidden||p.inert||p.getAttribute('aria-hidden')==='true'||style.visibility!=='visible'||style.display==='none'||+style.opacity<.08||style.pointerEvents==='none') return false
    }
    const point=document.elementFromPoint(Math.max(0,Math.min(innerWidth-1,rect.left+rect.width/2)),Math.max(0,Math.min(innerHeight-1,rect.top+rect.height/2)))
    return point===el||el.contains(point)
  }
  const body=(document.body?.innerText||'').trim()
  const notice=body.length<3500&&/verify (that )?you('re| are) (a )?human|please complete the following challenge|checking (your browser|if the site connection is secure)|are you a robot\?|подтвердите,? что вы (не робот|человек)|я не робот|пройдите проверку на робота|введите (код|символы) с картинки|请完成安全验证|请进行人机验证/i.test(body)
  if(mode==='notice') return notice || (body.length<3500 && /^\/(sorry|captcha)\//i.test(location.pathname))
  const selector='input:not([type="hidden"]),[role="checkbox"],button,label[for],[role="button"],[role="gridcell"]'
  for(const el of document.querySelectorAll(selector)){
    if(!shown(el)||el.matches(':disabled,[readonly],[aria-disabled="true"],[aria-checked="true"],:checked')) continue
    if(el.matches('input[type=password],input[type=email],input[type=search],input[type=tel]')) continue
    if(el.tagName==='LABEL' && !el.control?.matches('input[type=checkbox]')) continue
    const marked=el.closest('[id*="captcha" i],[name*="captcha" i],.g-recaptcha,.h-captcha,.cf-turnstile,#anomaly-modal,.anomaly-modal,#challenge-form,form[action*="captcha" i]')
    if(el.matches('button,[role="button"],input[type=submit]')&&!/verify|robot|human|подтверд|провер|captcha/i.test(el.innerText+' '+el.id)) continue
    if(marked||(notice&&el.matches('input[type=checkbox],[role=checkbox],label[for]'))||mode==='embedded') return true
  }
  return false
}

// A placeholder, badge, hidden frame, or text mentioning a challenge cannot trigger a prompt.
export async function inspectChallenge(page) {
  if(await page.evaluate(challengePresent,'manual')) return 'interactive'
  for(const frame of page.frames()){
    if(frame===page.mainFrame()||!/(?:recaptcha|hcaptcha|challenges\.cloudflare\.com)/i.test(frame.url())) continue
    let handle
    try{
      handle=await frame.frameElement()
      const visible=await handle.evaluate(el=>{
        const r=el.getBoundingClientRect()
        if(r.width<25||r.height<20||r.top>=innerHeight||r.bottom<=0||r.left>=innerWidth||r.right<=0) return false
        if(!el.checkVisibility({opacityProperty:true,visibilityProperty:true})) return false
        return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===el
      })
      if(visible && await frame.evaluate(challengePresent,'embedded')) return 'interactive'
    }catch{}finally{await handle?.dispose().catch(()=>{})}
  }
  return await page.evaluate(challengePresent,'notice')?'passive':'clear'
}

export function verificationPost(value,origin) {
  if(!origin) return false
  try {
    const u=new URL(value)
    if(u.protocol!=='https:'||u.port||u.username||u.password) return false
    const path=u.pathname
    if(/^(www\.google\.com|www\.recaptcha\.net|recaptcha\.google\.com)$/.test(u.hostname))
      return /^\/recaptcha\/(api2|enterprise)\//.test(path) || (u.origin===origin&&path.startsWith('/sorry/'))
    if(u.hostname==='challenges.cloudflare.com') return path.startsWith('/cdn-cgi/challenge-platform/')
    if(u.hostname==='api.hcaptcha.com') return /^\/(checkcaptcha|getcaptcha|checksiteconfig)(\/|$)/.test(path)
    if(/(^|\.)duckduckgo\.com$/.test(u.hostname) && /(^|\.)duckduckgo\.com$/.test(new URL(origin).hostname))
      return path==='/anomaly.js'
    return u.origin===origin && /^\/(cdn-cgi\/challenge-platform\/|captcha\/?$|captcha\/(check|verify)\/?$|validateCaptcha\/?$)/i.test(path)
  } catch {return false}
}

const prompt=`function run() {
  const app=Application.currentApplication()
  app.includeStandardAdditions=true
  app.activate()
  try {
    const r=app.displayDialog("Переключитесь в открывшееся окно Chrome. Пройдите проверку и отправьте ответ на самом сайте. Не вводите пароли, одноразовые коды или данные карты. После проверки работа продолжится автоматически. Если задания нет, нажмите «Другой путь».",{
      withTitle:"Qwen · проверка сайта",buttons:["Другой путь","Проверить"],defaultButton:"Проверить",cancelButton:"Другой путь"})
    return "check"
  } catch(e) {return "skip"}
}`
export function showPrompt() {
  const child=spawn('/usr/bin/osascript',['-l','JavaScript','-e',prompt],{stdio:['ignore','pipe','ignore']})
  const closeOnExit=()=>{if(child.exitCode===null) child.kill('SIGTERM')}
  process.once('exit',closeOnExit)
  child.once('close',()=>process.off('exit',closeOnExit))
  let value=''
  const reply=new Promise(resolve=>{
    child.stdout.on('data',x=>value+=x)
    child.once('error',()=>resolve('skip'))
    child.once('close',()=>resolve(value.trim()==='check'?'check':'skip'))
  })
  return {reply,close(){if(child.exitCode===null)child.kill('SIGTERM')}}
}

// A normal interstitial may clear by itself. Interactive challenges belong to the user.
export async function assist({detect,reveal,hide,report,promptUser=showPrompt,wait=delay}) {
  const inspect=async()=>{
    const state=await detect()
    return state===true?'interactive':state===false?'clear':state
  }
  if(await inspect()==='clear') return false
  report('waiting_site')
  let dialog
  try {
    for(let i=0;i<8;i++) {
      await wait(1000)
      if(await inspect()==='clear') return true
    }
    if(await inspect()!=='interactive') throw Error('challenge')
    await reveal()
    await wait(400)
    const ready=await inspect()
    if(ready==='clear') return true
    if(ready!=='interactive') throw Error('challenge')
    report('captcha')
    dialog=promptUser()
    let clear=0
    while(true) {
      const answer=await Promise.race([dialog.reply,wait(1200).then(()=>null)])
      if(answer==='skip') throw Error('challenge')
      const state=await inspect()
      const active=state==='interactive'
      if(state==='passive'){
        dialog.close()
        for(let i=0;i<6;i++){
          await wait(1000)
          if(await inspect()==='clear') return true
        }
        throw Error('challenge')
      }
      if(!active && (++clear>=2||answer==='check')) return true
      if(active) clear=0
      if(answer==='check'&&active) throw Error('challenge')
    }
  } finally {
    dialog?.close()
    await hide()
    report('running')
  }
}
