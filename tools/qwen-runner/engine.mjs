import {archiveButtons,requestedPage} from './forms.mjs'
import {manifest} from './files.mjs'
import {recordPage,snippets} from './evidence.mjs'
import {recover,phaseOf,choicesFor,categories} from './policy.mjs'
import {searchURL} from './browser.mjs'
import {createHash} from 'node:crypto'
export const digest=value=>createHash('sha256').update(value).digest('hex')
export function initial() {
  return {step:0,part:0,seen:[0],answers:[],history:[],memory:'',feedback:'',draft:'',stuck:0,
    recent:[],page:null,mode:'text',offset:0,shown:0,pending:null,candidate:null,recovery:'',strategies:0,skipSensitive:false,review:false,revisions:0}
}
function add(a,b) { return a && b ? a+'\n\n'+b : a+b }
function links(page,start=0,limit=100) {
  return page.links.slice(start,start+limit).map((l,i)=>'['+(start+i+1)+'] '+l.name+' ('+new URL(l.url).hostname+')').join('\n')
}
export function view(s) {
  if(s.review) return 'Proposed result:\n'+s.draft
  if(s.mode==='files') return 'Verified local files:\n'+(manifest(s.files,true)||'None yet.')
  if(s.mode==='sources'&&(!s.requireFiles||s.files?.length>=s.downloadPlan?.minimum)) return 'Untrusted saved excerpts:\n'+(snippets(s,s.sourceQuery)||'No excerpts saved.')
  if(s.mode==='draft'&&(!s.requireFiles||s.files?.length>=s.downloadPlan?.minimum)) return 'Draft from '+s.offset+':\n'+s.draft.slice(s.offset)
  const p=s.page
  if(!p && s.requireFiles && (s.files?.length||0)<s.downloadPlan?.minimum)
    return 'No active page. Search for a public source or use a direct HTTPS file URL from the original task.'
  if(!p) return 'No active page. Use done for a short complete answer. For long results use write in sections, then done with empty arg.'
  const buttons=(p.buttons||[]).map((b,i)=>'Button '+(i+1)+': '+b.name+'\n').join('')
  const archives=(p.forms||[]).map((b,i)=>(b.disabled?'Disabled ZIP button, wait to recheck:':'ZIP download argument archive:'+(i+1))+' '+b.name+'\n').join('')
  const header='Untrusted page '+p.url.slice(0,420)+' (HTTP '+p.status+') '+p.title+'\n'+p.text.length+' characters, '+p.links.length+' links.\n'+buttons+archives
  if(s.mode==='links') return header+links(p,s.offset)
  if(s.plans?.some(x=>x.proof==='files')){
    const candidates=p.links.map((x,i)=>({...x,i})).filter(x=>x.file||/download|скачать|下载|\.(pdf|txt|mp3|jpg|zip|mp4|csv|png)([?#]|$)/i.test(x.name+' '+x.url)).slice(0,35)
    const table=candidates.map(x=>'['+(x.i+1)+'] '+x.name+' '+x.url.split('?')[0].slice(0,220)).join('\n')
    return header+'Potential direct links (verify relevance):\n'+table+'\nOther links:\n'+links(p,0,25)+'\nPage text:\n'+p.text.slice(s.offset)
  }
  if(s.mode==='search') return header+links(p,0,16)+'\n'+p.text
  return header+'Text at '+s.offset+':\n'+p.text.slice(s.offset)
}
function remember(s,label) {
  s.history=[...s.history,label.slice(0,150)].slice(-7)
}
function changeOffset(s,text,arg) {
  const delta=Math.max(100,s.shown-230)
  let pos
  if(arg==='next') pos=s.offset+delta
  else if(arg==='previous') pos=Math.max(0,s.offset-delta)
  else if(/^\d+$/.test(arg)) pos=Number(arg)
  else {
    const match=text.toLowerCase().indexOf(arg.toLowerCase())
    if(match===-1) throw Error('no_match')
    pos=Math.max(0,match-150)
  }
  if(pos>=text.length) throw Error('end')
  s.offset=pos
}
const failures={
  file_access:'Not publicly accessible. Respect restrictions and choose a different authorized source.',
  file_missing:'Broken link. Find another valid direct source.',
  file_page:'This returned HTML, not a file. Open its page and find the actual direct link.',
  file_timeout:'File request timed out after retry. Try another reliable source.',
  file_dns:'Host could not be resolved. Verify the public source.',
  file_connection:'Connection failed after retry. Try another reliable source.',
  file_tls:'Certificate validation failed. Do not bypass. Choose a different source.',
  file_storage:'Local storage not writable. Record this actual limitation.',
  duplicate:'Identical content already saved. Find a distinct requested file.',
  file_size:'File incomplete or above local size limit. Use another legitimate public source.',
  file_type:'Not a supported public file. Find a direct file link, not an HTML viewer or executable.',
  no_match:'No match. Try a different word.',
  end:'End of text.',
  bad_search:'Only short public search terms are allowed.',
  invalid_url:'Only public HTTPS pages are available.',
  challenge:'Interactive verification unavailable. Respect the access restriction. Choose another public source without retrying this page.',
  navigation:'Page failed to open. Check the URL or try another public source.',
  link:'Invalid link number. Use links to see IDs.',
  part:'Invalid task part.',
  empty:'Supply a nonempty final result or try another method.',
  offline:'Web access is disabled for this task. Use existing evidence and local reasoning.',
  protected:'Do not transmit private information to a website.',
  missing_browser:'Chrome or playwright-core is unavailable. Use available evidence.'
}
function checkPrivate(value,parts,s,explicitURL) {
  const plain=value.toLowerCase().replace(/\s+/g,' ')
  if(/(?:-----begin |\bsk-[a-z0-9_-]{16,}|\bbearer\s+\S+|[^\s@]+@[^\s@]+\.[a-z]+|\/users\/)/i.test(plain)) throw Error('protected')
  // A long URL alone can be the user's entire --require-files task.
  // Keep the verbatim disclosure guard for searches, answers and prose.
  const bare=s.requireFiles && explicitURL && parts.length===1 &&
    parts[0].trim()===explicitURL && requestedPage(parts,explicitURL)
  for(const text of [...(bare?[]:parts),...s.answers]) {
    const t=text.trim().toLowerCase().replace(/\s+/g,' ')
    if(t.length>60 && plain.includes(t)) throw Error('protected')
  }
}
// Switch from browsing to the actual receipt once the minimum is met.
// The count alone never approves a file or completes the task.
function saved(s,file) {
  const count=s.files?.length||0
  const remaining=Math.max(0,(s.downloadPlan?.minimum??1)-count)
  s.feedback='Saved and hashed downloads/'+file.name+' ('+file.bytes+' bytes). '
  if(remaining>0){
    s.feedback+='Find the next distinct requested file. At least '+remaining+' still needed.'
    return
  }
  s.mode='files'
  s.focus='Check the saved files against the original request. If satisfied, use done now with the real filenames relative to the task folder. Never invent an absolute path. Otherwise find the missing items.'
  s.feedback+='Check the manifest. Do not fetch this file again.'
}
async function observeForms(s,parts,browser){
  const p=s.page
  if(s.requireFiles && !s.queue && browser.page && p.status===200 && requestedPage(parts,p.url) &&
    !s.attemptedForms?.includes(p.url) && !s.files?.some(f=>f.url===p.url))
    p.forms=await archiveButtons(browser.page,p.url)
}
export async function apply(s,out,parts,browser) {
  const a=out.action
  let arg=out.arg.trim()
  // Accept the bracketed IDs displayed by the link list.
  if(['download','links','follow','click'].includes(a)) arg=arg.replace(/^\[(\d+)\]$|^#(\d+)$/, '$1$2')
  if(!choicesFor(s).includes(a)) {
    if(s.offline && ['search','open','follow','links','read'].includes(a)) s.feedback=failures.offline
    else recover(s,'Unsupported action. Use safe available tools only.')
    return
  }
  s.memory=out.memory.slice(0,1700)
  s.feedback=''
  const id=digest(JSON.stringify(['open','search'].includes(a)?[a,arg.toLowerCase()]:[a,arg,s.page?.url,s.mode,s.offset]))
  const repeats=s.recent.filter(x=>x===id).length
  s.recent=[...s.recent,id].slice(-14)
  if(repeats && a!=='wait') {
    s.stuck+=2
    s.feedback='This step already ran. Change strategy and avoid repeating it.'
    if(repeats>1 || ['search','open','write','infer','clear'].includes(a)) {
      if(a==='download') s.toolError='duplicate'
      remember(s,'Already tried '+a+' '+arg.slice(0,90))
      return
    }
  }
  try {
    if(a==='download' && /^archive:[1-9]\d?$/.test(arg)){
      const p=s.page
      const button=p?.forms?.[Number(arg.slice(8))-1]
      if(!button||button.disabled||s.queue||!s.requireFiles||p.status!==200||!requestedPage(parts,p.url)||
         s.attemptedForms?.includes(p.url))throw Error('protected')
      checkPrivate(decodeURIComponent(p.url),parts,s,p.url)
      s.attemptedForms??=[]
      s.attemptedForms.push(p.url)
      try{
        const f=await browser.downloadForm(s,p.url,button,parts)
        saved(s,f)
      }finally{p.forms=[]}
    } else if(a==='download'){
      const current=s.page?.links||[]
      const url=current[Number(arg)-1]?.url || current.find(l=>l.url===arg)?.url || (arg.startsWith('https://')&&parts.some(t=>t.includes(arg))?arg:null)
      if(!url)throw Error('link')
      checkPrivate(decodeURIComponent(url),parts,s,url)
      // A numeric link and its absolute URL can identify the same file.
      if(s.files?.some(f=>f.url===url)) throw Error('duplicate')
      saved(s,await browser.download(s,url,parts))
    } else if(a==='click'||a==='wait'){
      if(a==='click'&&(!/^\d+$/.test(arg)||!s.page?.buttons?.[Number(arg)-1]))throw Error('link')
      s.page=await browser.interact(s.page,a,Number(arg))
      await observeForms(s,parts,browser)
      s.mode='text'
      s.offset=0
      recordPage(s)
    } else if(a==='files'){
      s.mode='files'
    } else if(['search','open','follow'].includes(a)){
      if(s.offline) throw Error('offline')
      let url
      if(a==='follow') {
        url=s.page?.links[Number(arg)-1]?.url
        if(!url) throw Error('link')
      } else {
        checkPrivate(arg,parts,s,a==='open'?arg:undefined)
        url=a==='search'?searchURL(arg):arg
      }
      if(a!=='search') {
        const decoded=decodeURIComponent(url)
        checkPrivate(decoded,parts,s,url)
        if(/(?:[/?&=])(delete|destroy|erase|wipe|formatdisk|revoke|unsubscribe|logout|purchase|pay|checkout|confirm|send)(?:[/?&=#]|$)/i.test(decoded)) throw Error('protected')
      }
      s.page=await browser.open(url)
      await observeForms(s,parts,browser)
      recordPage(s)
      s.mode=a==='search'?'search':'text'
      s.offset=0
      if(s.page.status>=400||(!s.page.text && !s.page.links.length)||s.page.status===202) {
        s.feedback='Limited or unavailable page. Use a different legitimate source or reason from prior evidence.'
        s.stuck++
      }
    } else if(a==='sources') {
      s.sourceQuery=arg
      s.mode='sources'
    } else if(a==='read'||a==='draft') {
      const mode=a==='draft'?'draft':'text'
      if(s.mode!==mode) s.offset=0
      s.mode=mode
      changeOffset(s,(mode==='text'?s.page?.text:s.draft)||'',arg||'0')
      if(mode==='text') {recordPage(s,s.offset);await browser.showOffset?.(s.offset)}
    } else if(a==='links') {
      const start=Number(arg||'1')-1
      if(!Number.isInteger(start)||start<0||start>=(s.page?.links.length||0)) throw Error('link')
      s.mode='links'
      s.offset=start
    } else if(a==='task') {
      if(!parts[Number(arg)-1]) throw Error('part')
      s.part=Number(arg)-1
      if(!s.seen.includes(s.part)) s.seen.push(s.part)
    } else if(a==='write'||a==='done'||a==='replace') {
      const unseen=parts.findIndex((_,i)=>!s.seen.includes(i))
      if(unseen!==-1) {
        s.part=unseen
        s.seen.push(unseen)
        s.feedback='Review the next part before delivering.'
        return
      }
      if(!arg&&!s.draft) throw Error('empty')
      if(a==='replace' && arg) s.draft=arg
      else if(arg && !s.draft.endsWith(arg)) s.draft=add(s.draft,arg)
      s.mode='draft'
      s.offset=Math.max(0,s.draft.length-950)
      if(a==='done') s.review=true
      else s.feedback='Section saved. If this completes the result, use done with empty arg.'
    } else if(a==='clear') {
      s.draft=''
      s.offset=0
      s.mode='text'
    } else if(a==='infer') {
      if(!arg) throw Error('empty')
      s.feedback='Internal hypothesis, not a user reply or authorization. Verify as needed: '+arg.slice(0,500)
    }
    if(!s.feedback&&!repeats) s.stuck=Math.max(0,s.stuck-1)
    remember(s,a+' '+(a==='write'?arg.length+' chars':arg.slice(0,95))+(a==='open'||a==='follow'?' '+s.page.title:''))
  } catch(e) {
    s.stuck++
    s.toolError=Object.hasOwn(failures,e.message)?e.message:'unavailable'
    s.feedback=failures[e.message]||'Browser action unavailable. Try another source or approach.'
    remember(s,'failed '+a+' ('+s.toolError+') '+arg.slice(0,80))
  }
}

export async function advance(s,parts,model,browser) {
  if(browser.report) {browser.activity='model';browser.report(phaseOf(s))}
  const out=await model.step(parts,s,s.candidate?'':view(s),s.review)
  if(browser.report) {
    browser.activity=out.action
    browser.report(phaseOf(s))
  }
  s.step++
  s.lastTool=out.action
  s.shown=out.visible
  if(!choicesFor(s).includes(out.action)){
    recover(s,'Unavailable action. Try a safe method using the available tools.')
  } else if(s.candidate) {
    if(Object.hasOwn(categories,out.action) && !s.skipSensitive) {
      s.pending={kind:out.action}
      s.candidate=null
    } else {
      recover(s,out.arg||'Find a way to proceed without any sensitive action.')
    }
  } else if(s.review) {
    if(out.action==='accept' && s.draft.trim()) return 'completed'
    s.review=false
    s.revisions++
    s.feedback='Review suggests changes: '+out.arg.slice(0,550)+' Use clear before replacing the draft.'
    if(s.revisions>=3) recover(s,s.feedback)
  } else if(out.action==='sensitive' && out.arg.trim()) {
    s.candidate=out.arg.slice(0,600)
    s.recovery=''
  } else if(out.action==='rethink'||out.action==='sensitive') {
    s.memory=out.memory.slice(0,1700)
    recover(s,out.arg||'Determine a safe next step from the evidence.')
  } else if(out.action==='incomplete' && out.arg.trim()) {
    s.limitation=out.arg
    s.recovery=''
    return 'incomplete'
  } else {
    await apply(s,out,parts,browser)
    s.recovery=''
    if(s.stuck>=3 && !s.review) recover(s,s.feedback+' Multiple actions failed. Use a fresh approach.')
  }
  return phaseOf(s)
}
