// A public archive button is a capability only on the exact list page.
// The model sees the label and a local index. Opaque site fields live only
// for the duration of one transfer and never enter a snapshot or checkpoint.
import {createHash} from 'node:crypto'
import {publicURL} from './browser.mjs'
import {inspectChallenge} from './challenge.mjs'

// Only task text may grant a download page. A link, hint or search result
// cannot add an origin to the set of pages allowed to post.
export function requestedPage(parts,url){
  return publicURL(url) && parts.some(text=>text.split(/[\s<>"'\[\]]+/).some(t=>t.replace(/[.,;!?]+$/,'')===url))
}
const selector='input[type=submit][name=download],button[name=download]'
function describe(el){
  const f=el.form
  if(!f || f.method!=='post'||f.enctype!=='application/x-www-form-urlencoded'||
    f.target||el.type!=='submit'||el.matches('[formaction],[formmethod],[formtarget],[formenctype]')||
    el.closest('[inert],[aria-disabled=true],[aria-hidden=true]')||
    !el.getClientRects().length||!el.checkVisibility({opacityProperty:true,visibilityProperty:true}))return
  const label=el.tagName==='INPUT'?el.value:el.innerText
  if(!label||label!==el.value||f.elements.length>3||
     Array.from(f.elements).some(x=>x!==el && (x.type!=='hidden'||x.disabled)))return
  return {endpoint:f.action,label,disabled:el.matches(':disabled'),fields:Array.from(f.elements,x=>[x.name,x.type,x.value])}
}
export function archiveForm(url,info){
  if(!publicURL(url)||!info)return
  const {endpoint,label,fields}=info
  if(!publicURL(endpoint)||!/^\/download(?:\/(?:file|archive|rom|zip))?\/?$/.test(new URL(endpoint).pathname)||
    endpoint!==new URL(url).origin+new URL(endpoint).pathname||
    !/^(?:Download|Скачать) [\p{L}\d][\p{L}\p{N} ._,!()+&'’\[\]—-]{0,135}\.zip$/iu.test(label)||
    /\b(?:purchase|delete|subscribe|pay|install|login|upload|send|checkout|buy|order|register|confirm)\b/i.test(label))return
  const body=new URLSearchParams()
  for(const [name,type,value] of fields){
    if(body.has(name))return
    if(name==='download'){
      if(type!=='submit'||value!==label)return
    }else if(name==='id'){
      if(type!=='hidden'||!/^\d{1,20}$/.test(value))return
    }else if(!['pass','token','nonce'].includes(name)||type!=='hidden'||!/^[-a-z0-9_+.=/:~]{8,256}$/i.test(value))return
    body.append(name,value)
  }
  if(!body.has('download')||!body.has('id')||body.size>3)return
  const key=createHash('sha256').update(endpoint+'#'+body.get('id')).digest('hex')
  return {endpoint,label,key,body:body.toString()}
}
export async function archiveButtons(page,url){
  const items=page.locator(selector),buttons=[]
  for(let index=0,n=Math.min(10,await items.count());index<n;index++){
    const info=await items.nth(index).evaluate(describe,undefined,{timeout:800}).catch(()=>null)
    const form=archiveForm(url,info)
    if(form)buttons.push({index,name:form.label,key:form.key,...(info.disabled?{disabled:true}:{})})
  }
  return buttons
}
export async function selectedForm(reader,url,button){
  const p=reader.page
  if(!p||p.isClosed()||reader.verificationOrigin||p.url()!==url||!Number.isInteger(button?.index)||
     button.index<0||button.index>=10)throw Error('protected')
  if(await inspectChallenge(p)!=='clear')throw Error('challenge')
  const el=p.locator(selector).nth(button.index)
  await el.click({trial:true,timeout:3000})
  const info=await el.evaluate(describe,undefined,{timeout:1500})
  const form=archiveForm(url,info)
  if(!form||info.disabled||button.disabled||form.key!==button.key||form.label!==button.name||p.url()!==url)throw Error('protected')
  return form
}
// One short-lived same-endpoint redirect. Never forward the POST body,
// cookies, credentials, or a token to another endpoint.
export function downloadRedirect(endpoint,location){
  if(!location||location.length>4096)throw Error('protected')
  const next=new URL(location,endpoint)
  if(next.origin+next.pathname!==endpoint||next.username||next.password||next.hash||
    next.searchParams.size!==1||!/^[-a-z0-9_+.=/:~]{8,2048}$/i.test(next.searchParams.get('token')||''))throw Error('protected')
  return next.href
}
