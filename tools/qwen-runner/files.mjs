import {buildLink,catalogPage,catalogDownload} from './catalog.mjs'
import {discPage,discLimit,diskHash,streamDisc,streamFormZip} from './archives.mjs'
import {gamePage,waitForAttachment,zipEnvelope} from './delayed.mjs'
import {mkdirSync,writeFileSync,lstatSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {createHash} from 'node:crypto'
import {request} from 'node:https'
import {requestedPage,selectedForm,downloadRedirect} from './forms.mjs'
import {lookup} from 'node:dns/promises'
import {isIPv4} from 'node:net'
import {external,publicURL as fileURL} from './browser.mjs'

const MB=1024*1024
// A generic link reached from a disc page still uses the ordinary limits.
const discRecord=f=>(discPage(f.url)||f.formZip===true && fileURL(f.url) && f.name.endsWith('.zip'))&&(!f.source||f.source===f.url)
const hash=data=>createHash('sha256').update(data).digest('hex')
export function fileType(data,mime){
  if(!data.length||data.length>64*MB) throw Error('file_size')
  const start=data.subarray(0,16).toString('latin1')
  if(start.startsWith('%PDF-') && data.subarray(-1024).includes('%%EOF')) return 'pdf'
  if(data.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))) return 'png'
  if(start.startsWith('\xff\xd8\xff')) return 'jpg'
  if(/^GIF8[79]a/.test(start)) return 'gif'
  if(start.startsWith('RIFF')&&start.slice(8,12)==='WEBP') return 'webp'
  if(start.startsWith('RIFF')&&start.slice(8,12)==='WAVE') return 'wav'
  if(start.startsWith('fLaC')) return 'flac'
  if(start.startsWith('OggS')) return 'ogg'
  if(start.startsWith('ID3')||(mime==='audio/mpeg' && data[0]===255 && (data[1]&224)===224)) return 'mp3'
  if(start.slice(4,8)==='ftyp'&&['audio/mp4','video/mp4'].includes(mime)) return mime==='audio/mp4'?'m4a':'mp4'
  if(['text/plain','text/csv','application/json'].includes(mime)&&!data.includes(0)){
    const text=new TextDecoder('utf-8',{fatal:true}).decode(data).trim()
    if(text && !/^(?:<|#!|MZ)/.test(text)){
      if(mime==='application/json'){JSON.parse(text);return 'json'}
      return mime==='text/csv'?'csv':'txt'
    }
  }
  throw Error('file_type')
}
export {publicURL as fileURL} from './browser.mjs'
// Only a prevalidated catalog mirror can carry a temporary signature.
async function pinnedGet(url,signal,headers,catalog){
  if(!fileURL(url) && !(catalog && buildLink(catalog,url) && fileURL(url.split("?")[0]))) throw Error('protected')
  return pinnedRequest(url,signal,headers)
}
async function pinnedRequest(url,signal,headers,body){
  const host=new URL(url).hostname
  const {address}=await lookup(host,{family:4})
  if(!external(address)){
    if(isIPv4(host)||!address.startsWith('198.18.')||!(await lookup('example.com',{family:4})).address.startsWith('198.18.')) throw Error('protected')
  }
  return new Promise((resolve,reject)=>{
    const req=request(url,{method:body?'POST':'GET',agent:false,family:4,signal,lookup:(_host,options,cb)=>cb(null,address,4),
      // Some network relays reset a Connection: close response before its
      // last TLS records arrive. Keep this request alive through the body.
      // agent:false still prevents socket reuse across validated addresses.
      headers:{Connection:'keep-alive','Accept-Encoding':'identity',...headers}},resolve)
    req.setTimeout(45000,()=>req.destroy(Object.assign(Error('file_timeout'),{code:'ETIMEDOUT'})))
    req.once('error',reject)
    req.end(body)
  })
}
export async function downloadForm(folder,s,url,reader,button,parts=[]){
  const explicit=s.queue?s.queue.current?.url===url:requestedPage(parts,url)
  if(!explicit||s.offline||!s.requireFiles||!s.plans?.some(x=>x.proof==='files')||
     s.page?.url!==url||s.page.status!==200||
     !s.page.forms?.includes(button)||!fileURL(url))throw Error('protected')
  const {endpoint,body}=await selectedForm(reader,url,button)
  ensureFolder(folder)
  const signal=AbortSignal.timeout(900000)
  let received=false
  const progress=(pos,total)=>{
    if(pos>0)received=true
    reader.transferProgress?.(pos,total)
  }
  const transfer=async()=>{
    const headers={Referer:url,Origin:new URL(url).origin,'Content-Type':'application/x-www-form-urlencoded','Content-Length':Buffer.byteLength(body)}
    const response=await pinnedRequest(endpoint,signal,headers,body)
    if(![302,303].includes(response.statusCode))return response
    response.destroy()
    const location=downloadRedirect(endpoint,response.headers.location)
    return pinnedRequest(location,signal,{Referer:url})
  }
  try{
    return await streamFormZip(folder,s.files??=[],url,transfer,progress)
  }catch(e){
    // A timeout before a response is ambiguous. Only offer a fresh page
    // when a successful binary response actually started delivering bytes.
    if(received && ['file_connection','file_timeout'].includes(failureCode(e)))
      throw Object.assign(Error(failureCode(e)),{interruptedArchive:true})
    throw e
  }
}
const referer={Referer:'https://www.romsgames.net/'}
async function fetchFile(url,remaining,signal,zip=false,catalog){
  if(remaining<0)throw Error('protected')
  const response=await pinnedGet(url,signal,zip==='game'?referer:{},catalog)
  if([301,302,303,307,308].includes(response.statusCode)&&response.headers.location){
    response.destroy()
    return fetchFile(new URL(response.headers.location,url).href,remaining-1,signal)
  }
  const declared=Number(response.headers['content-length'])
  if(response.statusCode!==200 || declared>64*MB) {
    response.destroy()
    if([401,403,407,429].includes(response.statusCode)) throw Error('file_access')
    if([404,410].includes(response.statusCode)) throw Error('file_missing')
    throw Error(response.statusCode===200?'file_size':'navigation')
  }
  const chunks=[]
  let length=0
  for await(const chunk of response) {
    length+=chunk.length
    if(length>64*MB)throw Error('file_size')
    chunks.push(chunk)
  }
  if(!response.complete||(Number.isFinite(declared)&&length!==declared)) throw Error('file_size')
  const data=Buffer.concat(chunks)
  if(/^text\/html/i.test(response.headers['content-type']||'')) throw Error('file_page')
  if(zip || (data.length>=4 && data.readUInt32LE(0)===0x04034b50)) {
    if(!/^application\/(?:zip|x-zip-compressed|octet-stream)(?:;|$)/i.test(response.headers['content-type']||'') || !zipEnvelope(data)) throw Error('file_type')
    return {data,ext:'zip',url}
  }
  const ext=fileType(data,(response.headers['content-type']||'').split(';')[0].trim().toLowerCase())
  return {data,ext,url}
}
export function ensureFolder(folder){
  mkdirSync(folder,{recursive:true,mode:0o700})
  if(!lstatSync(folder).isDirectory()) throw Error('protected')
}
export function persist(folder,files,{data,ext,url}){
  if(ext==='zip' && (!fileURL(url)||!zipEnvelope(data))) throw Error('file_type')
  if(!/^(zip|pdf|png|jpg|gif|webp|wav|flac|ogg|mp3|m4a|mp4|json|csv|txt)$/.test(ext)) throw Error('file_type')
  const sha=hash(data)
  if(files.some(f=>f.sha===sha)) throw Error('duplicate')
  if(!data.length||data.length>64*MB||files.reduce((n,f)=>n+(discRecord(f)?0:f.bytes),0)+data.length>512*MB) throw Error('file_size')
  ensureFolder(folder)
  const name=sha.slice(0,20)+'.'+ext
  const path=join(folder,name)
  try {writeFileSync(path,data,{mode:0o600,flag:'wx'})}
  catch(e){
    if(e.code!=='EEXIST'||!lstatSync(path).isFile()||lstatSync(path).size!==data.length||hash(readFileSync(path))!==sha) throw Error('protected')
  }
  const record={name,sha,bytes:data.length,url}
  if(['csv','txt','json'].includes(ext))record.preview=data.subarray(0,220).toString('utf8')
  files.push(record)
  return record
}
export function intact(folder,files=[]){
  try{
    if(!files.length) return true
    if(!lstatSync(folder).isDirectory()) return false
    return files.every(f=>{
      if(!/^[a-f0-9]{20}\.[a-z0-9]{2,5}$/.test(f.name)||f.bytes>(discRecord(f)?discLimit:64*MB)) return false
      const path=join(folder,f.name)
      const stat=lstatSync(path)
      return stat.isFile()&&stat.size===f.bytes&&diskHash(path,f.bytes)===f.sha
    })
  }catch{return false}
}
export function failureCode(e) {
  if(e.name==='TimeoutError')return 'file_timeout'
  if(['file_tls','file_storage','file_dns','file_connection','challenge','link','file_timeout','file_size','file_type','duplicate','protected','navigation','file_access','file_page','file_missing'].includes(e.message)) return e.message
  if(['ABORT_ERR','ETIMEDOUT','ESOCKETTIMEDOUT'].includes(e.code)) return 'file_timeout'
  if(['ENOTFOUND','EAI_AGAIN'].includes(e.code)) return 'file_dns'
  if(['ECONNRESET','ECONNREFUSED','EPIPE','EHOSTUNREACH','ENETUNREACH'].includes(e.code)) return 'file_connection'
  if(/TLS|SSL|CERT|ISSUER/.test(e.code||''))return 'file_tls'
  if(['ENOSPC','EACCES','EPERM','EROFS'].includes(e.code))return 'file_storage'
  if(e instanceof SyntaxError||e.code==='ERR_ENCODING_INVALID_ENCODED_DATA')return 'file_type'
  return 'unavailable'
}
// Retry transient transport failures only. Each attempt validates the URL,
// resolves DNS again and pins the checked address for every redirect.
export async function retryTransfer(transfer,wait=delay,budget=125000) {
  const pauses=[1500,6000,15000]
  const deadline=AbortSignal.timeout(budget)
  for(let attempt=0;;attempt++){
    if(deadline.aborted) throw Error('file_timeout')
    try {
      return await transfer(AbortSignal.any([deadline,AbortSignal.timeout(Math.floor(budget*.72))]))
    } catch(e) {
      const code=failureCode(e)
      if(deadline.aborted) throw Error('file_timeout')
      if(attempt>=pauses.length || !['file_connection','file_timeout','file_dns'].includes(code)) throw Error(code)
      await wait(pauses[attempt],undefined,{signal:deadline}).catch(()=>{throw Error('file_timeout')})
    }
  }
}
export const hasAttachment=url=>gamePage(url)||catalogPage(url)
export async function download(folder,s,url,reader,parts=[],model) {
  if(s.offline||!s.plans?.some(x=>x.proof==='files')) throw Error('protected')
  const specified=reader && parts.some(text=>text.split(/[\s<>"'()\[\]]+/).some(t=>t.replace(/[.,;!?]+$/,'')===url))
  if(specified && catalogPage(url)){
    const {target,zip}=await catalogDownload(reader,url,model)
    const file=await retryTransfer(signal=>fetchFile(target,0,signal,zip,url))
    if(!zip&&file.ext!=='png')throw Error('file_type')
    return persist(folder,s.files??=[],{...file,url})
  }
  const delayed=gamePage(url) && specified
  const target=delayed ? await waitForAttachment(reader,url,model) : url
  if(delayed && discPage(url)){
    ensureFolder(folder)
    let method
    const choose=s.queue && model ? async (start,total)=>{
      method??=(await model.structured(
        'Choose how to resume this interrupted public archive. stream keeps one continuous HTTP response. ranges uses up to three bounded requests with a strong validator and ordered checkpointing. Consider the size and prior failures. Use a single stream if uncertain.',
        [['Bytes received',String(start)],['Total bytes',String(total)],['Last error',s.queue?.failures?.[url]]],
        {method:['stream','ranges']},100)).method
      s.queue.transfers??=[]
      s.queue.transfers.push({step:s.step,method,start,total})
      return method==='ranges'
    }:undefined
    return retryTransfer(signal=>streamDisc(folder,s.files??=[],url,
      (start,end,tag)=>pinnedGet(target,signal,start?{...referer,Range:'bytes='+start+'-'+(end??''),
        ...(tag?{'If-Range':tag}:{})}:referer),reader.transferProgress,choose),delay,3600000)
  }
  const file=await retryTransfer(signal=>fetchFile(target,delayed?0:4,signal,delayed?'game':false))
  if(delayed)file.url=url
  try {return persist(folder,s.files??=[],file)}
  catch(e){throw Error(failureCode(e))}
}
export function manifest(files=[],withSummary=false){
  if(!files.length)return ''
  const summary=files.length+' saved files, '+new Set(files.map(f=>f.url)).size+' distinct source URLs, '+new Set(files.map(f=>f.sha)).size+' distinct SHA-256 hashes. Entries may be abbreviated in the model context.'
  return (withSummary?summary+'\n':'')+files.map((f,i)=>[i+1,f.name,f.bytes+' bytes',f.url.slice(0,270),...(f.source&&f.source!==f.url?['via',f.source]:[])].join(' ')).join('\n')
}
