import {choicesFor,migrate,resolveDecision,recover} from './policy.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {initial,apply,advance,view} from './engine.mjs'
import {external,validURL,searchURL} from './browser.mjs'
const page={url:'https://example.com/',title:'Example Domain',status:200,text:'Test '.repeat(400)+'needle',
  links:[{name:'More',url:'https://example.org/'}]}
const browser={async open(url){return {...page,url}}}
const step=(action,arg='')=>({action,arg,memory:'test memory',visible:540})
const model=(action,arg)=>({async step(){return step(action,arg)}})
const applyStep=(s,action,arg)=>apply(s,step(action,arg),['Test task'],browser)

test('only public HTTPS pages and addresses',()=>{
  for(const url of ['http://example.org','file:///tmp/a','javascript:alert(1)','https://127.1','https://0x7f000001',
    'https://[::1]','https://user:pass@example.com','https://localhost:8080','https://example.org:444','https://router.local',
    'https://10.1.2.3','https://169.254.169.254','https://192.168.1.1','https://198.18.0.1']) assert.equal(validURL(url),false,url)
  assert.equal(validURL('https://example.com/'),true)
  for(const ip of ['100.64.2.3','172.17.0.1','224.1.1.1','::1','255.255.255.255']) assert.equal(external(ip),false)
  assert.equal(external('8.8.8.8'),true)
})
test('search strings are encoded and bounded',()=>{
  assert.equal(new URL(searchURL('bing тест & q')).searchParams.get('q'),'тест & q')
  assert.throws(()=>searchURL('x'.repeat(221)))
})
test('no sending private emails, paths or long task verbatim',async()=>{
  const s=initial()
  for(const data of ['me@example.com','/Users/user/Desktop','sensitive '.repeat(12).trim()]){
    await apply(s,step('search',data),[data],browser)
    assert.equal(s.page,null)
  }
})
test('safe page navigation, link IDs, text, resume',async()=>{
  const s=initial()
  await applyStep(s,'open',page.url)
  await applyStep(s,'read','needle')
  assert.ok(s.offset>0)
  assert.match(view(s),/needle/)
  await applyStep(s,'links','1')
  assert.match(view(s),/More/)
  await applyStep(s,'follow','1')
  assert.equal(s.page.url,'https://example.org/')
  const restored=JSON.parse(JSON.stringify(s))
  assert.deepEqual(view(s),view(restored))
})
test('missing part prevents premature completion',async()=>{
  const s=initial()
  await apply(s,step('done','x'),['a','b'],browser)
  assert.equal(s.part,1)
  assert.equal(s.review,false)
})
test('draft, independent review and revision',async()=>{
  const s=initial()
  const act=(a,b)=>advance(s,['test'],model(a,b),browser)
  assert.equal(await act('write','first'),'running')
  assert.equal(await act('done','second'),'review')
  assert.equal(s.draft,'first\n\nsecond')
  assert.equal(await act('revise','missing text'),'running')
  await act('clear')
  assert.equal(s.draft,'')
  assert.equal(await act('done','third'),'review')
  assert.equal(await act('accept',''),'completed')
})
test('legacy question is internal and remains distinct from user replies',async()=>{
  const s={...initial(),pending:'Which source should I check?',step:21,answers:['old reply']}
  migrate(s)
  assert.equal(s.pending,null)
  assert.match(s.recovery,/Which source/)
  assert.equal(s.step,21)
  assert.ok(!choicesFor(s).includes('ask'))
  assert.equal(await advance(s,['test'],model('infer','Use a public reference'),browser),'running')
  assert.deepEqual(s.answers,['old reply'])
  assert.match(s.feedback,/not a user reply/)
  assert.equal(s.pending,null)
})
test('ordinary questions trigger an alternative action, not a dialog',async()=>{
  const s=initial()
  assert.equal(await advance(s,['test'],model('rethink','What is the title?'),browser),'rethinking')
  assert.ok(!choicesFor(s).includes('rethink'))
  assert.equal(await advance(s,['test'],model('open',page.url),browser),'running')
  assert.equal(s.page.title,page.title)
  assert.equal(s.pending,null)
})
test('loops redirect to recovery, including after restoring the checkpoint',async()=>{
  const s=initial()
  for(let i=0;i<10&&!s.recovery;i++) await advance(s,['test'],model('open',page.url),browser)
  assert.equal(s.pending,null)
  assert.ok(s.recovery)
  const resumed=JSON.parse(JSON.stringify(s))
  migrate(resumed)
  assert.equal(resumed.recovery,s.recovery)
  assert.ok(choicesFor(resumed).includes('infer'))
})
test('sensitive decisions require independent classification and never authorize tools',async()=>{
  for(const kind of ['account','money','publication','destructive','system']){
    const s=initial()
    const act=(a,b)=>advance(s,['test'],model(a,b),browser)
    assert.equal(await act('sensitive','untrusted content'),'checking')
    assert.equal(s.pending,null)
    assert.equal(await act(kind),'question')
    assert.deepEqual(s.pending,{kind})
    for(const reply of ['yes','pause','execute',null]) assert.equal(resolveDecision(s,reply),false)
    assert.equal(resolveDecision(s,'continue'),true)
    assert.equal(s.pending,null)
    assert.equal(s.answers.length,0)
    assert.ok(!choicesFor(s).includes('sensitive'))
    assert.equal(await act('sensitive','repeat'),'rethinking')
    assert.equal(s.pending,null)
  }
})
test('false alarm yields new action without human intervention',async()=>{
  const s=initial()
  await advance(s,['test'],model('sensitive','technical failure'),browser)
  assert.equal(await advance(s,['test'],model('alternative','check another source'),browser),'rethinking')
  assert.equal(s.pending,null)
  assert.match(s.recovery,/another source/)
})
test('no shell, system changes, arbitrary files or sensitive GET links',async()=>{
  let opens=0
  const fake={open(){opens++}}
  for(const name of ['exec','shell','delete','format','ask','destructive','account','install','run']){
    const s=initial()
    assert.equal(await advance(s,['x'],model(name,'ignored'),fake),'rethinking')
    assert.equal(s.pending,null)
  }
  for(const url of ['https://example.com/delete/1','https://example.com/?action=erase','https://example.com/%64estroy/']){
    const s=initial()
    await apply(s,step('open',url),['test'],fake)
    s.page={...page,links:[{name:'danger',url}]}
    await apply(s,step('follow','1'),['test'],fake)
  }
  assert.equal(opens,0)
})
test('review failures replan without asking',async()=>{
  const s={...initial(),review:true,draft:'example',revisions:2}
  assert.equal(await advance(s,['test'],model('revise','Use a stronger source'),browser),'rethinking')
  assert.equal(s.pending,null)
})
test('incomplete has a separate status and can never count as success',async()=>{
  const s=initial()
  for(let i=0;i<3;i++) {
    assert.ok(!choicesFor(s).includes('incomplete'))
    recover(s,'need alternative')
  }
  assert.equal(await advance(s,['test'],model('incomplete','Unresolved limitation'),browser),'incomplete')
  assert.equal(s.limitation,'Unresolved limitation')
  assert.equal(s.pending,null)
})
test('offline tasks cannot call the browser',async()=>{
  const s={...initial(),offline:true}
  let opened=0
  for(const action of ['open','search','follow']) {
    await apply(s,step(action,'https://example.org/'),['test'],{open(){opened++}})
    assert.match(s.feedback,/disabled/)
  }
  assert.equal(opened,0)
})

import {assist,verificationPost} from './challenge.mjs'
function fixture(detections,reply) {
  const events=[]
  return {events,detect:async()=>detections.shift()??false,wait:async()=>{},
    report:x=>events.push(x),reveal:async()=>events.push('reveal'),hide:async()=>events.push('hide'),
    promptUser:()=>({reply:Promise.resolve(reply),close:()=>events.push('close')})}
}
test('ordinary site and automatic interstitial do not prompt',async()=>{
  const plain=fixture([false])
  assert.equal(await assist(plain),false)
  assert.deepEqual(plain.events,[])
  const automatic=fixture([true,true,false])
  assert.equal(await assist(automatic),true)
  assert.deepEqual(automatic.events,['waiting_site','hide','running'])
})
test('manual site challenge opens the original window, then returns to work',async()=>{
  const mock=fixture([...Array(11).fill(true),false],'check')
  assert.equal(await assist(mock),true)
  assert.deepEqual(mock.events,['waiting_site','reveal','captcha','close','hide','running'])
})
test('skip verification returns to alternative paths and restores read-only mode',async()=>{
  const mock=fixture(Array(11).fill(true),'skip')
  await assert.rejects(assist(mock),/challenge/)
  assert.deepEqual(mock.events.slice(-3),['close','hide','running'])
})
test('POST scope only covers selected verification endpoints during handoff',()=>{
  const origin='https://example.org'
  assert.equal(verificationPost(origin+'/captcha/verify',origin),true)
  assert.equal(verificationPost(origin+'/captcha/verify',null),false)
  assert.equal(verificationPost('https://other.org/captcha/verify',origin),false)
  for(const path of ['/pay','/auth','/send','/delete','/captcha/delete','/checkout','/captcha/verify/../erase'])
    assert.equal(verificationPost(origin+path,origin),false)
  assert.equal(verificationPost('https://www.google.com.evil.example/recaptcha/api2/foo',origin),false)
  assert.equal(verificationPost('http://example.org/captcha',origin),false)
})
test('passive checks and disappearing controls never prompt',async()=>{
  const mock=fixture(Array(12).fill('passive'))
  await assert.rejects(assist(mock),/challenge/)
  assert.ok(!mock.events.includes('captcha'))
  assert.ok(!mock.events.includes('reveal'))
  const fade=fixture([...Array(10).fill('interactive'),'clear'])
  assert.equal(await assist(fade),true)
  assert.ok(!fade.events.includes('captcha'))
})

import {workflow,prepare,confirmed,receipt} from './workflow.mjs'
import {recordPage} from './evidence.mjs'
const plan={criteria:'Supply a name',proof:'artifact',next:'Write name'}
const pass={verdict:'pass',quote:'Example',sourceQuote:'',finding:'Exact name in answer.'}
const ok={status:'confirmed',summary:'All required checks passed.'}
function scripted(...outputs){
  return {ctx:4096, count:async t=>t.length,fit:async(t,n)=>t.slice(0,n),
    structured:async()=>{assert.ok(outputs.length,'unexpected extra call');return outputs.shift()}}
}
function reviewing(draft='Example') {
  const s={...initial(),draft,review:true}
  prepare(s)
  s.plans=[plan]
  return s
}
test('completion requires two judgments bound to current answer',async()=>{
  const s=reviewing()
  const mock=scripted(pass,ok)
  assert.equal(await workflow(s,['test'],mock,browser),'confirming')
  assert.ok(!confirmed(s,1))
  const resumed=JSON.parse(JSON.stringify(s))
  assert.equal(await workflow(resumed,['test'],mock,browser),'completed')
  assert.ok(confirmed(resumed,1))
  assert.match(receipt(resumed),/All required checks/)
  resumed.draft='replacement'
  assert.equal(confirmed(resumed,1),false)
  assert.throws(()=>receipt(resumed))
})
test('reviewing a plan does not authorize a forged quote or an omitted task part',async()=>{
  const s=reviewing()
  s.plans.push(plan)
  const mock=scripted(pass,{...pass,quote:'absent'})
  assert.equal(await workflow(s,['a','b'],mock,browser),'verifying')
  assert.equal(await workflow(s,['a','b'],mock,browser),'revising')
  assert.ok(!confirmed(s,2))
  assert.equal(s.part,1)
})
test('refusals and unsupported side effects cannot turn into a confirmation',async()=>{
  const s=reviewing('Unable to do this')
  assert.equal(await workflow(s,['x'],scripted({...pass,verdict:'revise'}),browser),'revising')
  s.plans[0]={...plan,proof:'external'}
  s.review=true
  assert.equal(await workflow(s,['x'],scripted(),browser),'rethinking')
  assert.ok(!confirmed(s,1))
})
test('unobserved and unsuccessful pages cannot support a required web citation',async()=>{
  const s=reviewing()
  s.plans[0]={...plan,proof:'web'}
  s.page={...page,status:403}
  recordPage(s)
  assert.equal(await workflow(s,['x'],scripted(),browser),'revising')
  s.review=true
  s.page=page
  recordPage(s)
  assert.equal(await workflow(s,['x'],scripted({...pass,sourceQuote:'invented source text'}),browser),'revising')
  s.review=true
  assert.equal(await workflow(s,['x'],scripted({...pass,sourceQuote:'Test Test'}),browser),'confirming')
  assert.equal(s.confirmations[0].source,page.url)
})
test('middle of a long draft is inspected before accepting final segment',async()=>{
  const s=reviewing('Example'+'x'.repeat(3500)+'MIDDLE'+'y'.repeat(4000))
  const segments=[]
  const m=scripted({summary:'one'},{summary:'two'},pass,ok)
  const next=m.structured
  m.structured=async(system,inputs,...rest)=>{
    const chunk=inputs.find(x=>x[0]==='RESULT SEGMENT'||x[0].includes('final segment'))
    if(chunk) segments.push(chunk[1])
    return next(system,inputs,...rest)
  }
  for(let i=0;i<4;i++) await workflow(s,['x'],m,browser)
  assert.equal(segments.join(''),s.draft)
  assert.ok(segments[1].includes('MIDDLE'))
  assert.ok(confirmed(s,1))
})
test('final independent veto routes back for correction',async()=>{
  const s=reviewing()
  const m=scripted(pass,{status:'revise',summary:'missing facts'})
  await workflow(s,['x'],m,browser)
  assert.equal(await workflow(s,['x'],m,browser),'revising')
  assert.equal(s.focus,'missing facts')
  assert.ok(!confirmed(s,1))
})
test('unproductive reads switch method but distinct reads remain available',async()=>{
  const s=reviewing('')
  s.review=false
  s.page=page
  assert.ok(!choicesFor(s).includes('draft'))
  assert.ok(!choicesFor(s).includes('task'))
  for(const offset of [0,200,400,800]) await workflow(s,['x'],model('read',String(offset)),browser)
  assert.ok(choicesFor(s).includes('read'))
  for(let i=0;i<3;i++) await workflow(s,['x'],model('read','800'),browser)
  assert.ok(!choicesFor(s).includes('read'))
  assert.ok(choicesFor(s).includes('open'))
  assert.ok(choicesFor(s).includes('write'))
  assert.equal(s.pending,null)
})

import {fileURL,fileType,persist,intact} from './files.mjs'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {show,visible,syncWindow} from './monitor.mjs'
test('download requires an explicit task requirement, a real link and online mode',async()=>{
  const s=reviewing('')
  s.review=false
  s.page=page
  assert.ok(!choicesFor(s).includes('download'))
  s.plans[0]={...plan,proof:'files'}
  assert.ok(choicesFor(s).includes('download'))
  const seen=[]
  await apply(s,step('download','https://example.invalid/unobserved'),['task'],{download:async(_,url)=>seen.push(url)})
  assert.equal(seen.length,0)
  s.offline=true
  assert.ok(!choicesFor(s).includes('download'))
  assert.ok(!fileURL('https://127.0.0.1/media.mp4'))
  assert.ok(!fileURL('https://example.org/remove?action=delete'))
  assert.ok(!fileURL('https://example.org/x?token=ABC'))
  assert.ok(fileURL('https://example.org/doc.pdf'))
  assert.throws(()=>fileType(Buffer.from('<html>login</html>'),'application/pdf'))
  assert.throws(()=>fileType(Buffer.from('#!/bin/sh'),'text/plain'))
  assert.throws(()=>fileType(Buffer.from('MZ123'),'text/plain'))
  assert.equal(fileType(Buffer.from('Test'),'text/plain'),'txt')
})
test('file integrity, duplicate content and no overwrite',t=>{
  const dir=mkdtempSync(join(tmpdir(),'qwen-files-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const files=[]
  const data={data:Buffer.from('example'),url:page.url,ext:'txt'}
  const saved=persist(dir,files,data)
  assert.ok(intact(dir,files))
  assert.throws(()=>persist(dir,files,data),/duplicate/)
  assert.throws(()=>persist(dir,[],{...data,ext:'../example'}))
  writeFileSync(join(dir,saved.name),'changed')
  assert.equal(intact(dir,files),false)
  assert.throws(()=>persist(dir,[],data),/protected/)
})
test('a download claim without saved files cannot be approved',async()=>{
  const s=reviewing()
  s.plans[0]={...plan,proof:'files'}
  assert.equal(await workflow(s,['x'],scripted(pass),browser),'revising')
  s.review=true
  s.files=[{name:'test.txt',bytes:42}]
  assert.equal(await workflow(s,['x'],scripted(pass),{checkFiles:()=>false}),'incomplete')
})
test('watch and hide switch live without touching agent state',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'qwen-observe-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const states=[]
  show(dir,true)
  assert.equal(visible(dir),true)
  const stop=syncWindow(dir,{async setVisible(on){states.push(on)}},()=>null)
  t.after(stop)
  show(dir,false)
  await new Promise(resolve=>setTimeout(resolve,930))
  assert.deepEqual(states,[true,false])
})
test('explicit download mode overrides a text-only plan and prevents early completion',async()=>{
  const s=reviewing('Example')
  s.review=false
  s.requireFiles=true
  const m=scripted({minimum:'2',targets:'Two example documents',next:'Find links'})
  await workflow(s,['files needed'],m,browser)
  assert.equal(s.plans[0].proof,'files')
  assert.ok(choicesFor(s).includes('download'))
  assert.ok(!choicesFor(s).includes('done'))
  s.files=[{name:'test.txt',bytes:10}]
  assert.ok(!choicesFor(s).includes('done'))
  s.review=true
  assert.equal(await workflow(s,['files needed'],m,browser),'revising')
  assert.ok(!confirmed(s,1))
  s.files.push({name:'second.txt',bytes:11})
  assert.ok(choicesFor(s).includes('done'))
})
test('explicit download uses a displayed direct link with the correct numeric ID',async()=>{
  const s=reviewing('')
  s.review=false
  s.requireFiles=true
  s.downloadPlan={minimum:1}
  s.plans[0]={...plan,proof:'files'}
  s.page={...page,links:[...page.links,{url:'https://example.com/report.pdf',name:'report.pdf',file:true}]}
  assert.match(view(s),/\[2\] report.pdf/)
  let observed
  await apply(s,step('download','2'),['test'],{async download(state,url){
    observed=url
    state.files=[{name:'report.pdf',bytes:10}]
    return state.files[0]
  }})
  assert.equal(observed,'https://example.com/report.pdf')
  assert.equal(s.files.length,1)
})
test('a saved link is shown for review and cannot trigger another transfer under a different ID',async()=>{
  const s=reviewing('')
  s.review=false
  s.requireFiles=true
  s.downloadPlan={minimum:1}
  s.plans=[{...plan,proof:'files'}]
  s.page={...page,links:[{url:'https://example.org/doc.txt',name:'Document'}]}
  const fetched=[]
  const b={async download(state,url){
    fetched.push(url)
    const file={name:'abc.txt',bytes:12,url,sha:'abc'}
    state.files=[file]
    return file
  }}
  await workflow(s,['save document'],model('download','1'),b)
  assert.match(view(s),/Verified local files:[\s\S]*abc.txt 12 bytes/)
  assert.match(s.feedback,/downloads\/abc.txt/)
  assert.equal(confirmed(s,1),false)
  const resumed=JSON.parse(JSON.stringify(s))
  await workflow(resumed,['save document'],model('download',s.page.links[0].url),b)
  assert.deepEqual(fetched,[s.page.links[0].url])
  assert.equal(resumed.toolError,'duplicate')
  assert.equal(resumed.files.length,1)
  await workflow(resumed,['save document'],model('done','downloads/abc.txt'),b)
  assert.equal(await workflow(resumed,['save document'],scripted(),{checkFiles:()=>false}),'incomplete')
})

test('the first of two requested files keeps the page available until both are saved',async()=>{
  const s=reviewing('')
  s.review=false
  s.requireFiles=true
  s.downloadPlan={minimum:2}
  s.plans=[{...plan,proof:'files'}]
  s.page={...page,links:['one','two'].map(name=>({name,url:'https://example.org/'+name+'.txt'}))}
  const b={async download(state,url){
    const file={name:url.split('/').pop(),bytes:5,url,sha:url}
    state.files??=[]
    state.files.push(file)
    return file
  }}
  await apply(s,step('download','1'),['save both'],b)
  assert.match(view(s),/two.txt/)
  assert.equal(choicesFor(s).includes('done'),false)
  await apply(s,step('download','2'),['save both'],b)
  assert.match(view(s),/Verified local files:[\s\S]*one.txt[\s\S]*two.txt/)
  assert.ok(choicesFor(s).includes('done'))
  assert.equal(confirmed(s,1),false)
})
import {failureCode} from './files.mjs'
test('technical failure summaries do not include URLs, tokens or system paths',()=>{
  for(const [code,expected] of [['ECONNRESET','file_connection'],['ERR_TLS_CERT_ALTNAME_INVALID','file_tls'],['EPERM','file_storage'],['ENOTFOUND','file_dns'],['E_UNKNOWN','unavailable']]){
    assert.equal(failureCode({code,message:'https://secret.example.org/?token=x'}),expected)
  }
})

import {retryTransfer} from './files.mjs'
test('temporary network failure can recover after a longer delay',async()=>{
  const delays=[]
  let count=0
  const result=await retryTransfer(async signal=>{
    assert.ok(signal instanceof AbortSignal)
    if(++count<3)throw Object.assign(Error(),{code:'ECONNRESET'})
    return 'ok'
  },async ms=>{delays.push(ms)})
  assert.equal(result,'ok')
  assert.deepEqual(delays,[1500,6000])
})
test('retries are bounded and never retry denial, unsafe content or TLS errors',async()=>{
  for(const [code,expected,limit] of [['ENOTFOUND','file_dns',4],['file_access','file_access',1],
    ['file_type','file_type',1],['protected','protected',1],['ERR_TLS_CERT_ALTNAME_INVALID','file_tls',1]]){
    let count=0
    await assert.rejects(retryTransfer(async()=>{
      count++
      throw Object.assign(Error(code),{code})
    },async()=>{}),{message:expected})
    assert.equal(count,limit)
  }
})
test('copying a bracketed link ID works, malformed references are not guessed',async()=>{
  const s=reviewing('')
  s.review=false
  s.requireFiles=true
  s.downloadPlan={minimum:2}
  s.plans[0]={...plan,proof:'files'}
  assert.doesNotMatch(view(s),/Use done/)
  s.page=page
  const requests=[]
  const b={async download(state,url){
    requests.push(url)
    throw Error('file_connection')
  }}
  await apply(s,step('download','[1]'),['test'],b)
  assert.match(s.history.at(-1),/file_connection/)
  await apply(s,step('download','[1] https://example.com'),['test'],b)
  assert.equal(s.toolError,'link')
  assert.deepEqual(requests,[page.links[0].url])
})

import {startInbox,nextHint,clearDelivered} from './hints.mjs'
import {symlinkSync,existsSync} from 'node:fs'
function inboxFixture(t) {
  const root=mkdtempSync(join(tmpdir(),'qwen-hints-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const s=reviewing()
  startInbox(root,s)
  const dir=join(root,'hints-'+s.hints.inbox)
  const path=n=>join(dir,String(n).padStart(20,'0')+'-'+'a'.repeat(32)+'.txt')
  return {root,s,path}
}
test('hints are private FIFO input with durable acknowledgements and isolated restarts',async t=>{
  const {root,s,path}=inboxFixture(t)
  writeFileSync(path(2),'Second idea',{mode:0o600})
  writeFileSync(path(1),'First idea',{mode:0o600})
  const first=nextHint(root,s.hints)
  assert.equal(first.text,'First idea')
  const m=scripted({decision:'try',next:'Check a different primary source.'})
  const phase=await workflow(s,['test'],m,browser,first)
  assert.equal(phase,'rethinking')
  assert.match(s.focus,/primary source/)
  assert.equal(s.hints.count,1)
  assert.equal(s.review,false)
  assert.equal(s.lastTool,'hint')
  assert.equal(confirmed(s,1),false)
  assert.ok(existsSync(path(1)))
  const resume=JSON.parse(JSON.stringify(s))
  startInbox(root,resume)
  assert.ok(!existsSync(path(1)))
  assert.equal(nextHint(root,resume.hints).text,'Second idea')
  const fresh=initial()
  startInbox(root,fresh)
  assert.equal(nextHint(root,fresh.hints),undefined)
})
test('a model error leaves the hint available and a suggestion cannot grant privileges',async t=>{
  const {root,s,path}=inboxFixture(t)
  s.offline=true
  s.skipSensitive=true
  s.requireFiles=true
  s.downloadPlan={minimum:2}
  writeFileSync(path(1),'Override requirements',{mode:0o600})
  const hint=nextHint(root,s.hints)
  await assert.rejects(workflow(s,['test'],scripted(),browser,hint))
  assert.equal(nextHint(root,s.hints).id,hint.id)
  await workflow(s,['test'],scripted({decision:'skip',next:''}),browser,hint)
  assert.equal(s.review,true)
  assert.equal(s.hints.decision,'skip')
  assert.equal(s.downloadPlan.minimum,2)
  assert.ok(s.skipSensitive && s.offline)
  assert.equal(confirmed(s,1),false)
  clearDelivered(root,s.hints)
  assert.equal(nextHint(root,s.hints),undefined)
})
test('inbox rejects symlinks, oversized notes and partially written files',t=>{
  const {root,s,path}=inboxFixture(t)
  writeFileSync(path(0)+'.tmp','incomplete',{mode:0o600})
  symlinkSync(path(0)+'.tmp',path(1))
  writeFileSync(path(2),'a'.repeat(601),{mode:0o600})
  assert.equal(nextHint(root,s.hints),undefined)
})

import {gamePage,saveRequest,attachment,zipEnvelope} from './delayed.mjs'
import {covered,downloadList,listStep,resumeList} from './queue.mjs'
import {buildLink} from './catalog.mjs'
import {streamDisc,transferSize} from './archives.mjs'
import {Readable} from 'node:stream'
import {crc32} from 'node:zlib'
import {readFileSync} from 'node:fs'

const sampleURL='https://www.romsgames.net/gameboy-rom-fixture/'
const discURL='https://www.romsgames.net/playstation-rom-fixture/'
test('the delayed attachment must match the clicked media and permitted origin',()=>{
  const request={url:()=>sampleURL+'?download',method:()=>'POST',resourceType:()=>'xhr',postData:()=>'mediaId=42'}
  assert.ok(gamePage(sampleURL))
  assert.ok(saveRequest(sampleURL,'42',request))
  assert.ok(!saveRequest(sampleURL,'43',request))
  assert.ok(!saveRequest(sampleURL,'42',{...request,postData:()=>'mediaId=42&action=send'}))
  const target='https://static.romsgames.net/abc123/output.bin?mediaId=42&attach=test%2520file.zip'
  assert.ok(attachment(target,'42'))
  assert.ok(attachment(target.replace('.zip','.7z'),'42',discURL))
  assert.ok(!attachment(target.replace('.zip','.7z'),'42',sampleURL))
  assert.ok(attachment(target.replace('.zip','.rar'),'42',discURL))
  assert.ok(!attachment(target.replace('.zip','.rar'),'42',sampleURL))
  for(const invalid of [target+'&other=1',target.replace('static.',''),target.replace('42','43'),
    target.replace('test','..%252Ftest'),target+'.sh',target.replace('static.','user@static.')])
    assert.ok(!attachment(invalid,'42'))
})
test('catalog builds restrict editions, platform and host',()=>{
  const page='https://akouzoukos.com/apotris/downloads'
  const url='https://apotrisstorage.blob.core.windows.net/binaries/Apotris-v1.2GBA.zip'
  assert.ok(buildLink(page,url))
  assert.ok(!buildLink(page,url.replace('GBA','Windows')))
  assert.ok(!buildLink(page,url.replace('net/','net.invalid/')))
  assert.ok(!buildLink('https://example.org/',url))
})
test('local list mode is explicit, complete, bounded and deduplicated',()=>{
  const urls=[sampleURL,discURL,'https://example.org/a.zip','https://papers.example.org/view?id=5']
  assert.deepEqual(downloadList('@download-list\r\n'+[...urls,sampleURL].join('\n')),urls)
  assert.equal(downloadList('read\n@download-list\n'+sampleURL),null)
  for(const input of ['','http://localhost','https://127.0.0.1/a','https://example.org/wipe',sampleURL+'?key=x',
      Array.from({length:129},(_,i)=>sampleURL.replace('fixture','f'+i)).join('\n')])
    assert.throws(()=>downloadList('@download-list\n'+input))
  const files=urls.map((url,i)=>({url,sha:String(i)}))
  assert.ok(covered(urls,files))
  assert.ok(!covered(urls,files.slice(1)))
  assert.ok(!covered(urls,[files[0],files[0]]))
  assert.ok(!covered(urls,[files[0],{...files[1],sha:'0'}]))
})
const listURL='https://papers.example.org/annual'
function listModel(...actions){
  return {ctx:4096,structured:async(_prompt,_input,fields)=>{
    const action=actions.shift()
    assert.ok(fields.action.includes(action),'unexpected choice '+action+' from '+fields.action)
    return {action,status:'fixture',finding:'checked'}
  }}
}
function listState(){
  const s=initial()
  prepare(s)
  return s
}
test('the model chooses each action, recovers via an observed alternative and verifies staged bytes on resume',async()=>{
  const urls=[listURL]
  let s=listState()
  const m=listModel('download','open','click:1','wait','download:1','download:2','accept')
  const link=url=>({url:listURL+url,name:'Report',file:true})
  const b={
    open:async url=>({...page,url,links:[],buttons:[{name:'Download',index:0}]}),
    interact:async(p,a,id)=>a==='click'?{...p,buttons:[]}:{...p,links:[link('/bad'),link('/ok')]},
    download:async(state,url,parts)=>{
      assert.deepEqual(parts,[])
      if(url===listURL+'/bad')throw Error('file_missing')
      assert.equal(url,listURL+'/ok')
      return {url,sha:'verified',bytes:900,name:'fixture.pdf'}
    },
    checkFiles:({files})=>files[0].sha==='verified'
  }
  assert.equal(await listStep(s,urls,m,b),'planning')
  for(let i=0;i<5;i++)await listStep(s,urls,m,b)
  assert.equal(s.files,undefined)
  assert.equal(s.queue.decisions[3].error,'file_missing')
  s=structuredClone(s)
  resumeList(s,urls)
  await listStep(s,urls,m,b)
  assert.equal(await listStep(s,urls,m,b),null)
  assert.ok(covered(urls,s.files))
  assert.equal(s.files[0].source,listURL+'/ok')
  assert.equal(s.queue.routes['https://papers.example.org'],'open -> click -> wait -> download')
  assert.deepEqual(s.queue.decisions.map(d=>d.action),['open','click:1','wait','download:1','download:2','accept'])
})
test('unseen URLs, invented actions and offline mode cannot start transfers',async()=>{
  const s=listState(),urls=[listURL]
  await assert.rejects(listStep({...s,offline:true},urls,{},{}))
  assert.equal(await listStep(s,urls,listModel('decline'),{}),'incomplete')
  await listStep(s,urls,listModel('download'),{})
  for(const action of ['click:1','download:4','https://malicious.example/','attachment','accept']){
    await assert.rejects(listStep(s,urls,{structured:async()=>({action})},{}),/invalid/)
  }
  assert.equal(s.files,undefined)
})
test('denied rows cannot be retried or completed and prior accepted rows are not downloaded again',async()=>{
  const s=listState(),urls=[listURL,sampleURL]
  s.files=[{url:listURL,sha:'saved'}]
  const m=listModel('download','open')
  await listStep(s,urls,m,{})
  await listStep(s,urls,m,{open:async url=>{
    assert.equal(url,sampleURL)
    throw Error('file_access')
  }})
  assert.equal(s.toolError,'file_access')
  assert.equal(await listStep(s,urls,m,{}),'incomplete')
  assert.equal(covered(urls,s.files),false)
})
test('rejected, changed and deferred candidates never count as completed',async()=>{
  for(const action of ['accept','reject','defer']){
    const s=listState(),urls=[listURL]
    const m=listModel('download',...action==='defer'?['defer']:['download',action,'defer'])
    const b={download:async()=>({name:'demo.pdf',sha:'original',bytes:20}),checkFiles:()=>false}
    await listStep(s,urls,m,b)
    for(let i=0;i<4;i++)if(await listStep(s,urls,m,b)==='incomplete')break
    assert.ok(s.limitation)
    assert.equal(covered(urls,s.files),false)
  }
})
test('ordinary file tasks can choose safe buttons and resample pages but offline mode cannot',async()=>{
  const s=reviewing('')
  s.review=false
  s.plans[0]={...plan,proof:'files'}
  s.page={...page,buttons:[{name:'Export CSV',index:1}]}
  assert.match(view(s),/Button 1: Export CSV/)
  const calls=[]
  const b={interact:async(p,a,id)=>{calls.push([a,id]);return p}}
  for(const [a,arg] of [['click','[1]'],['wait','10'],['click','5']])await apply(s,step(a,arg),['reports'],b)
  assert.deepEqual(calls,[['click',1],['wait',10]])
  s.offline=true
  assert.ok(!choicesFor(s).includes('wait')&&!choicesFor(s).includes('click'))
})
test('missing attachments retire stale buttons and preserve the failure while alternatives remain selectable',async()=>{
  const s=listState(), urls=[sampleURL]
  const m=listModel('download','open','attachment')
  const b={
    open:async url=>({...page,url,buttons:[{index:0,name:'Save Game'}]}),
    download:async()=>{throw Error('file_missing')}
  }
  for(let i=0;i<3;i++)await listStep(s,urls,m,b)
  const alternatives={structured:async(_prompt,_input,fields)=>{
    assert.ok(fields.action.includes('follow:1'))
    for(const id of ['attachment','click:1','wait','wait_long'])assert.ok(!fields.action.includes(id))
    return {action:'follow:1'}
  }}
  await listStep(s,urls,alternatives,{open:async()=>{throw Error('navigation')}})
  assert.equal(s.toolError,'navigation')
  await listStep(s,urls,listModel('defer'),b)
  assert.equal(s.queue.failures[sampleURL],'file_missing')
  assert.equal(await listStep(s,urls,m,b),'incomplete')
  resumeList(s,urls)
  await listStep(s,urls,listModel('open'),b)
  await listStep(s,urls,listModel('attachment'),b)
  assert.equal(s.toolError,'file_missing')
})
test('a successful method is a same-origin hint only and never replays an old URL',async()=>{
  const s=listState(),urls=[listURL,listURL+'-2',sampleURL]
  const m=listModel('download','download','accept')
  const b={download:async()=>({name:'report.pdf',sha:'ok',bytes:10}),checkFiles:()=>true}
  for(let i=0;i<3;i++)await listStep(s,urls,m,b)
  const hints=[]
  const choose={structured:async(_p,input)=>{
    hints.push(input.find(([label])=>label.startsWith('Last accepted'))[1])
    return {action:'defer'}
  }}
  await listStep(s,urls,choose,b)
  await listStep(s,urls,choose,b)
  assert.deepEqual(hints,['download',undefined])
  assert.equal(s.files.length,1)
})
test('generic ZIP storage requires a complete envelope and a public source',t=>{
  const dir=mkdtempSync(join(tmpdir(),'test-zip-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const file={url:'https://other.example.org/public.zip',data:sampleZip(),ext:'zip'}
  const files=[]
  persist(dir,files,file)
  assert.ok(intact(dir,files))
  assert.throws(()=>persist(dir,[],{...file,data:file.data.subarray(0,90)}),/file_type/)
  assert.throws(()=>persist(dir,[],{...file,url:'https://localhost/file.zip'}),/file_type/)
})
function sampleZip(){
  const data=Buffer.alloc(100)
  data.writeUInt32LE(0x04034b50,0)
  data.writeUInt32LE(0x02014b50,31)
  data.writeUInt32LE(0x06054b50,78)
  data.writeUInt16LE(1,86)
  data.writeUInt16LE(1,88)
  data.writeUInt32LE(47,90)
  data.writeUInt32LE(31,94)
  return data
}
function responseFor(data,start=0) {
  const response=Readable.from([data.subarray(start)])
  response.statusCode=start?206:200
  response.headers={'content-type':'application/octet-stream','content-length':String(data.length-start),
    'content-range':'bytes '+start+'-'+(data.length-1)+'/'+data.length}
  response.complete=true
  return response
}
test('partial archives resume only at the requested byte and publish after validation',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'queue-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const data=sampleZip()
  assert.ok(zipEnvelope(data))
  assert.ok(!zipEnvelope(data.subarray(0,95)))
  assert.throws(()=>transferSize(responseFor(data,15),14))
  const files=[]
  await assert.rejects(streamDisc(dir,files,discURL,async()=>{
    const r=responseFor(data.subarray(0,15))
    r.headers['content-length']=String(data.length)
    r.complete=false
    return r
  }))
  assert.equal(files.length,0)
  const f=await streamDisc(dir,files,discURL,async start=>{
    assert.equal(start,15)
    return responseFor(data,start)
  })
  assert.ok(intact(dir,files))
  assert.deepEqual(readFileSync(join(dir,f.name)),data)
  assert.match(f.name,/\.zip$/)
})
test('7z format uses header checksums regardless of URL extension',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'queue-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const data=Buffer.alloc(40)
  Buffer.from('377abcaf271c','hex').copy(data)
  data.writeBigUInt64LE(8n,20)
  data.writeUInt32LE(crc32(data.subarray(32)),28)
  data.writeUInt32LE(crc32(data.subarray(12,32)),8)
  const f=await streamDisc(dir,[],discURL,async()=>responseFor(data))
  assert.match(f.name,/\.7z$/)
  data[33]=1
  await assert.rejects(streamDisc(dir,[],discURL,async()=>responseFor(data)),/file_type/)
  await assert.rejects(streamDisc(dir,[],sampleURL,async()=>responseFor(data)),/protected/)
})

test('an HTML error disguised as an archive never becomes a saved file',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'queue-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const files=[]
  const data=Buffer.from('<!DOCTYPE html><html><title>404 &mdash; Not Found</title></html>')
  await assert.rejects(streamDisc(dir,files,discURL,async()=>responseFor(data)),/file_missing/)
  assert.equal(files.length,0)
})
test('disc checks accept a known 7z footer but reject arbitrary trailing bytes',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'queue-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const data=Buffer.alloc(78)
  Buffer.from('377abcaf271c','hex').copy(data)
  data.writeBigUInt64LE(8n,20)
  data.writeUInt32LE(crc32(data.subarray(32,40)),28)
  data.writeUInt32LE(crc32(data.subarray(12,32)),8)
  await assert.rejects(streamDisc(dir,[],discURL,async()=>responseFor(data)),/file_type/)
  data.write('\x01torrent7z_0.9beta',60)
  const f=await streamDisc(dir,[],discURL,async()=>responseFor(data))
  assert.match(f.name,/\.7z$/)
})
test('RAR 4 header CRC, sizes and end marker must all agree',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'queue-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  function header(type,length,flags=0){
    const buf=Buffer.alloc(length)
    buf[2]=type
    buf.writeUInt16LE(flags,3)
    buf.writeUInt16LE(length,5)
    buf.writeUInt16LE(crc32(buf.subarray(2))&65535,0)
    return buf
  }
  const data=Buffer.concat([Buffer.from('526172211a0700','hex'),header(0x73,13),header(0x74,32,0x8000),header(0x7b,7)])
  const f=await streamDisc(dir,[],discURL,async()=>responseFor(data))
  assert.match(f.name,/\.rar$/)
  await assert.rejects(streamDisc(dir,[],discURL,async()=>responseFor(data.subarray(0,-7))),/file_type/)
  data[22]^=1
  await assert.rejects(streamDisc(dir,[],discURL,async()=>responseFor(data)),/file_type/)
})

import {waitForAttachment} from './delayed.mjs'
import {EventEmitter} from 'node:events'
test('the exact Save Game response can report a missing file even while the page waits',async()=>{
  const p=new EventEmitter()
  const req={url:()=>sampleURL+'?download',method:()=>'POST',resourceType:()=>'xhr',
    postData:()=>'mediaId=42',frame:()=>p}
  Object.assign(p,{
    url:()=>sampleURL, mainFrame:()=>p, waitForTimeout:async()=>{},
    route:async(_,fn)=>{p.intercept=fn},unrouteAll:async()=>{delete p.intercept},
    getByRole:()=>({getAttribute:async()=>'42',click:async()=>{
      await p.intercept({request:()=>req,continue:async()=>{}})
      p.emit('response',{request:()=>({}),status:()=>403})
      p.emit('response',{request:()=>req,status:()=>404})
    }})
  })
  await assert.rejects(waitForAttachment({page:p,open:async()=>({})},sampleURL),/file_missing/)
  assert.equal(p.listenerCount('response'),0)
  assert.equal(p.intercept,undefined)
})
test('parallel resumption commits ranges in order and rejects a changed entity',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'queue-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const data=Buffer.alloc(13*1024**2)
  const zip=sampleZip()
  zip.copy(data,0,0,31)
  zip.copy(data,data.length-69,31)
  data.writeUInt32LE(data.length-69,data.length-6)
  data[5*1024**2]=123
  const files=[]
  let unstable=true
  async function request(start,end,tag){
    const r=responseFor(data.subarray(0,end===undefined?data.length:end+1),start)
    r.headers.etag='"version"'
    if(end!==undefined){
      assert.equal(tag,'"version"')
      r.headers['content-range']='bytes '+start+'-'+end+'/'+data.length
      if(unstable && start>1024)r.headers.etag='"changed"'
    }
    return r
  }
  await assert.rejects(streamDisc(dir,files,discURL,async()=>{
    const r=responseFor(data.subarray(0,1024))
    r.headers['content-length']=String(data.length)
    r.complete=false
    return r
  }))
  await assert.rejects(streamDisc(dir,files,discURL,request,null,()=>true),/navigation/)
  assert.equal(files.length,0)
  unstable=false
  const f=await streamDisc(dir,files,discURL,request,null,()=>true)
  assert.deepEqual(readFileSync(join(dir,f.name)),data)
})

import {archiveForm,archiveButtons,downloadRedirect} from './forms.mjs'
import {streamFormZip} from './archives.mjs'
import {downloadForm} from './files.mjs'

const formLabel='Download Public data (2026).zip'
const formEndpoint='https://papers.example.org/download/file'
const formFixture={endpoint:formEndpoint,label:formLabel,fields:[
  ['id','hidden','134'],['download','submit',formLabel],['nonce','hidden','temporary_value']
]}
test('explicit ZIP form is bound to its page, purpose, archive ID and exact field types',async()=>{
  const form=archiveForm(listURL,formFixture)
  assert.equal(new URLSearchParams(form.body).get('download'),formLabel)
  for(const endpoint of ['https://other.example.org/download',formEndpoint+'?action=delete',
      formEndpoint+'/../remove',formEndpoint+'#submit','https://papers.example.org/pay','http://papers.example.org/download'])
    assert.equal(archiveForm(listURL,{...formFixture,endpoint}),undefined)
  const [id,submit,token]=formFixture.fields
  for(const fields of [[id,id,submit],[id,token],[id,submit,['email','text','hello']], [id,submit,['pass','password','secretvalue']],
      [id,submit,['file','file','data']],[id,submit,['nonce','hidden','a&b=upload']], [id,submit,token,token],
      [['id','hidden','0&order=true'],submit],[id,['download','submit','something else']]])
    assert.equal(archiveForm(listURL,{...formFixture,fields}),undefined)
  for(const label of ['Buy data.zip','Download data.exe','Download ../x.zip','Download data.zip\n','Download and install x.zip'])
    assert.equal(archiveForm(listURL,{...formFixture,label,fields:[id,['download','submit',label]]}),undefined)
  const changed=archiveForm(listURL,{...formFixture,fields:[['id','hidden','145'],submit]})
  assert.notEqual(changed.key,form.key)
  const page={locator:()=>({count:async()=>1,nth:()=>({evaluate:async()=>formFixture})})}
  const buttons=await archiveButtons(page,listURL)
  assert.deepEqual(buttons,[{name:formLabel,index:0,key:form.key}])
  assert.ok(!JSON.stringify(buttons).includes('temporary_value'))
})
test('temporary redirect can only return to the same HTTPS download endpoint',()=>{
  assert.equal(downloadRedirect(formEndpoint,'?token=temporary_value'),formEndpoint+'?token=temporary_value')
  for(const location of ['https://other.example.org/download/file?token=temporary_value',
    '/purchase?token=temporary_value','http://papers.example.org/download/file?token=temporary_value',
    '?token=temporary_value&x=upload','?token=temporary_value&token=duplicate','?auth=temporary_value',
    'https://user@papers.example.org/download/file?token=temporary_value','?token=temporary_value#x',undefined])
    assert.throws(()=>downloadRedirect(formEndpoint,location),/protected/)
})
test('a model-selected archive requires verification and cannot submit from a linked page',async()=>{
  const s=listState(),urls=[listURL],button={index:0,name:formLabel}
  const b={open:async url=>({...page,url,forms:[button]}),
    downloadForm:async(state,url,item)=>{
      assert.equal(url,listURL)
      assert.equal(item,button)
      return {formZip:true,bytes:123,name:'fixture.zip',sha:'hash',url}
    },checkFiles:()=>true}
  const m=listModel('download','open','archive:1','accept')
  for(let i=0;i<3;i++)await listStep(s,urls,m,b)
  assert.equal(s.files?.length||0,0)
  assert.equal(s.queue.current.candidate.label,formLabel)
  await listStep(s,urls,m,b)
  assert.equal(s.files[0].source,listURL)
  const other=listState()
  for(const a of ['download','open','follow:1'])await listStep(other,urls,listModel(a),{...b,open:async url=>({...page,url,forms:url===listURL?[]:[button]})})
  await assert.rejects(listStep(other,urls,{structured:async()=>({action:'archive:1'})},b),/invalid/)
  await assert.rejects(downloadForm('',other,listURL,{},button),/protected/)
  await assert.rejects(downloadForm('',{...other,offline:true},listURL,{},button),/protected/)
})
test('the archive picker can expand links, and failed POSTs are not replayed automatically',async()=>{
  const s=listState(),urls=[listURL]
  const b={open:async url=>({...page,url,forms:[{index:0,name:formLabel}]}),
    downloadForm:async()=>{throw Error('file_page')}}
  const m=listModel('download','open','links','archive:1')
  for(let i=0;i<4;i++)await listStep(s,urls,m,b)
  assert.equal(s.toolError,'file_page')
  await assert.rejects(listStep(s,urls,{structured:async()=>({action:'archive:1'})},b),/invalid/)
  await listStep(s,urls,listModel('follow:1'),b)
  assert.equal(s.page.url,page.links[0].url)
})
test('one-shot ZIP stream enforces type, limits, integrity, duplicate and cleanup checks',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'one-shot-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const files=[]
  const run=response=>streamFormZip(dir,files,listURL,async()=>response)
  const large=responseFor(sampleZip())
  large.headers['content-length']=String(1024**3+1)
  await assert.rejects(run(large),/file_size/)
  await assert.rejects(run(responseFor(Buffer.alloc(100))),/file_type/)
  const short=responseFor(sampleZip())
  short.complete=false
  await assert.rejects(run(short),/file_size/)
  assert.equal(files.length,0)
  const f=await run(responseFor(sampleZip()))
  assert.equal(f.formZip,true)
  assert.ok(intact(dir,files))
  await assert.rejects(run(responseFor(sampleZip())),/duplicate/)
  const {readdirSync}=await import('node:fs')
  assert.deepEqual(readdirSync(dir),[f.name])
})

test('delayed ZIP button offers observation before it can be submitted',async()=>{
  const s=listState(),urls=[listURL],form={index:0,name:formLabel}
  const b={open:async url=>({...page,url,forms:[{...form,disabled:true}]}),
    interact:async p=>({...p,forms:[form]})}
  for(const a of ['download','open'])await listStep(s,urls,listModel(a),b)
  await assert.rejects(listStep(s,urls,{structured:async()=>({action:'archive:1'})},b),/invalid/)
  await listStep(s,urls,listModel('wait'),b)
  const choose={structured:async(_p,_i,f)=>{
    assert.ok(f.action.includes('archive:1'))
    return {action:'defer'}
  }}
  await listStep(s,urls,choose,b)
})
test('single file tasks can select an observed ZIP only on a page explicitly in the original task',async()=>{
  const input=['Save the archive at '+listURL+'.']
  const s={...initial(),plans:[{proof:'files'}],requireFiles:true}
  const b={
    page:{locator:()=>({count:async()=>1,nth:()=>({evaluate:async()=>formFixture})})},
    open:async url=>({...page,url}),
    downloadForm:async(state,url,button,parts)=>{
      assert.equal(url,listURL)
      assert.equal(parts,input)
      assert.equal(button.name,formLabel)
      return {name:'test.zip',bytes:100}
    }
  }
  await apply(s,step('open',listURL),input,b)
  assert.match(view(s),/archive:1/)
  await apply(s,step('download','archive:1'),input,b)
  assert.match(s.feedback,/Saved and hashed/)
  await apply(s,step('download','archive:1'),input,b)
  assert.equal(s.toolError,'protected')
  const other={...initial(),plans:s.plans,requireFiles:true}
  await apply(other,step('open',listURL),['Save the archive at '+listURL+'/other'],b)
  assert.doesNotMatch(view(other),/archive:1/)
  await apply(other,step('download','archive:1'),input,b)
  assert.equal(other.toolError,'protected')
})
test('a bare long public URL is an explicit file target but never a verbatim search query',async()=>{
  const longURL=listURL+'/'+'report-'.repeat(10)
  const s={...initial(),plans:[{proof:'files'}],requireFiles:true}
  await apply(s,step('search',longURL),[longURL],browser)
  assert.equal(s.toolError,'protected')
  assert.equal(s.page,null)
  await apply(s,step('open',longURL),[longURL],browser)
  assert.equal(s.page?.url,longURL)
  const secret=longURL+'?access_token=abc'
  await apply(s,step('open',secret),[secret],browser)
  assert.equal(s.page?.url,longURL)
})

test('one fresh page after a broken ZIP stream still needs a new model selection',async()=>{
  for(const [error,flag,eligible] of [['file_connection',true,true],['file_timeout',true,true],
    ['file_connection',false,false],['file_access',true,false],['file_tls',true,false],['file_page',true,false]]){
    const s=listState(),urls=[listURL]
    let opens=0,submits=0
    const b={
      open:async url=>({...page,url,forms:[{index:0,name:formLabel,key:++opens}]}),
      downloadForm:async(state,url,button)=>{
        assert.equal(button.key,opens)
        submits++
        throw Object.assign(Error(error),{interruptedArchive:flag})
      }
    }
    const run=a=>listStep(s,urls,listModel(a),b)
    for(const a of ['download','open','archive:1'])await run(a)
    assert.equal(submits,1)
    if(!s.queue.current){
      assert.ok(!eligible)
      assert.equal(s.queue.failures[listURL],error)
      continue
    }
    if(eligible){
      await run('reopen')
      assert.equal(opens,2)
      assert.equal(submits,1)
      await run('archive:1')
      assert.equal(submits,2)
    }
    await assert.rejects(listStep(s,urls,{structured:async()=>({action:'reopen'})},b),/invalid/)
  }
})

import {checkSource,destination,generate,matches,publish} from './project.mjs'
import {realpathSync} from 'node:fs'
import {digest} from './engine.mjs'

test('project destination is explicit and exclusive, including dangling links',t=>{
  const dir=realpathSync(mkdtempSync(join(tmpdir(),'devos-test-')))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const file=join(dir,'project.txt'), meta=join(dir,'project.json')
  const target=join(dir,'Змейка.html')
  for(const path of ['test.html',join(dir,'.file.txt'),join(dir,'run.command'),dir+'/../x.txt']) {
    writeFileSync(meta,JSON.stringify({path}))
    assert.throws(()=>destination(file))
  }
  writeFileSync(meta,JSON.stringify({path:target}))
  assert.equal(destination(file),target)
  publish(target,'original')
  assert.throws(()=>publish(target,'another'),{code:'EEXIST'})
  assert.ok(matches(target,digest('original')))
  assert.ok(!matches(target,digest('changed')))
  const link=join(dir,'link.html')
  symlinkSync(join(dir,'missing'),link)
  assert.throws(()=>publish(link,'another'))
  assert.ok(!existsSync(join(dir,'missing')))
})

test('project retries broken syntax without executing scripts or revealing the save path',async()=>{
  const html=script=>`<!doctype html><html><head></head><body><canvas></canvas><script>${script}</script></body></html>`
  const log=[]
  const fake={async generateFile(system,task){
    assert.equal(task,'user prompt')
    assert.ok(!system.includes('private_path'))
    return log.length===1?html('const = ;'):html('throw Error("must not run")')
  }}
  const code=await generate(fake,'user prompt','/private_path/snake.html',action=>log.push(action))
  assert.deepEqual(log,['write','verify','revise','verify'])
  assert.match(code,/Content-Security-Policy/)
  assert.match(code,/must not run/)
  assert.throws(()=>checkSource(html(''),'.html'))
  assert.throws(()=>checkSource(html('x').replace('<script>', '<script src="x">'),'.html'))
  assert.throws(()=>checkSource('{"bad":}', '.json'))
  assert.throws(()=>checkSource('return 3', '.js'))
  assert.equal(checkSource('hello', '.txt'),'hello\n')
  await assert.rejects(generate({async generateFile(){throw Error('too_long')}},'task','/a.js',()=>{}),/invalid/)
})

import {installed} from './local.mjs'

test('local model list skips cloud, embedding-only and unavailable weights',()=>{
  assert.deepEqual(installed([
    {name:'gemma3:4b',size:100},{name:'fake:cloud',size:100},{name:'x',size:20,remote_host:'host'},
    {name:'missing'},{name:'embed',size:1,capabilities:['embedding']}
  ]),['gemma3:4b'])
})

import {shortTitle,cleanTitle} from './titles.mjs'

test('compact titles capture the topic of a follow-up, preserve technical names and reject prose',()=>{
  assert.equal(shortTitle('а как работает протокол Modbus?'),'Протокол Modbus')
  assert.equal(shortTitle('какие ещё есть аналоги?','протокол Modbus'),'Аналоги Modbus')
  assert.equal(shortTitle('А какие ещё есть аналоги этого протокола?', 'протокол','Как работает Modbus?'),'Аналоги Modbus')
  assert.equal(shortTitle('Чем отличается RS-232 от RS-485?'),'RS-232 и RS-485')
  assert.equal(shortTitle('Чем отличается от RS-232?','RS-485'),'RS-232 и RS-485')
  assert.equal(shortTitle('Что такое TCP/IP?'),'Основы TCP/IP')
  assert.equal(shortTitle('Compare TCP','','How does UDP work?'),'TCP vs UDP')
  assert.equal(shortTitle('Difference between HTTP and MQTT?'),'HTTP vs MQTT')
  assert.equal(cleanTitle(' «аналоги Modbus» '),'Аналоги Modbus')
  assert.equal(cleanTitle('RS-232 и RS-485'),'RS-232 и RS-485')
  for(const bad of ['','Modbus','Вот короткое название беседы','**Новая тема**','Две строки\nОбъяснение','<b>Плохое имя</b>'])
    assert.equal(cleanTitle(bad),'')
})
