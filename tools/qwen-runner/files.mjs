import {mkdirSync,writeFileSync,lstatSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {createHash} from 'node:crypto'
import {get} from 'node:https'
import {lookup} from 'node:dns/promises'
import {isIPv4} from 'node:net'
import {external,validURL} from './browser.mjs'

const MB=1024*1024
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
export function fileURL(value){
  if(!validURL(value)||value.length>4096) return false
  try{
    const u=new URL(value)
    if(/[?&](?:access_token|password|secret|session|auth|api_key|token)=/i.test(u.search))return false
    return !/(?:[/?&=])(delete|destroy|erase|wipe|formatdisk|revoke|unsubscribe|logout|purchase|pay|checkout|confirm|send)(?:[/?&=#]|$)/i.test(decodeURIComponent(value))
  }catch{return false}
}
async function fetchFile(url,remaining,signal){
  if(!fileURL(url)||remaining<0) throw Error('protected')
  const host=new URL(url).hostname
  const {address}=await lookup(host,{family:4})
  if(!external(address)){
    if(isIPv4(host)||!address.startsWith('198.18.')||!(await lookup('example.com',{family:4})).address.startsWith('198.18.')) throw Error('protected')
  }
  const response=await new Promise((resolve,reject)=>{
    const req=get(url,{agent:false,family:4,signal,lookup:(_host,options,cb)=>cb(null,address,4),
      headers:{'Accept-Encoding':'identity'}},resolve)
    req.once('error',reject)
  })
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
  const ext=fileType(data,(response.headers['content-type']||'').split(';')[0].trim().toLowerCase())
  return {data,ext,url}
}
export function ensureFolder(folder){
  mkdirSync(folder,{recursive:true,mode:0o700})
  if(!lstatSync(folder).isDirectory()) throw Error('protected')
}
export function persist(folder,files,{data,ext,url}){
  if(!/^(pdf|png|jpg|gif|webp|wav|flac|ogg|mp3|m4a|mp4|json|csv|txt)$/.test(ext)) throw Error('file_type')
  const sha=hash(data)
  if(files.some(f=>f.sha===sha)) throw Error('duplicate')
  if(!data.length||data.length>64*MB||files.reduce((n,f)=>n+f.bytes,0)+data.length>512*MB) throw Error('file_size')
  ensureFolder(folder)
  const name=sha.slice(0,20)+'.'+ext
  const path=join(folder,name)
  try {writeFileSync(path,data,{mode:0o600,flag:'wx'})}
  catch(e){
    if(e.code!=='EEXIST'||!lstatSync(path).isFile()||lstatSync(path).size!==data.length||hash(readFileSync(path))!==sha) throw Error('protected')
  }
  const record={name,sha,bytes:data.length,url}
  files.push(record)
  return record
}
export function intact(folder,files=[]){
  try{
    if(!files.length) return true
    if(!lstatSync(folder).isDirectory()) return false
    return files.every(f=>{
      if(!/^[a-f0-9]{20}\.[a-z0-9]{2,5}$/.test(f.name)||f.bytes>64*MB) return false
      const path=join(folder,f.name)
      const stat=lstatSync(path)
      return stat.isFile()&&stat.size===f.bytes&&hash(readFileSync(path))===f.sha
    })
  }catch{return false}
}
export function failureCode(e) {
  if(['file_size','file_type','duplicate','protected','navigation','file_access','file_page','file_missing'].includes(e.message)) return e.message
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
export async function retryTransfer(transfer,wait=delay) {
  const pauses=[1500,6000,15000]
  const deadline=AbortSignal.timeout(125000)
  for(let attempt=0;;attempt++){
    if(deadline.aborted) throw Error('file_timeout')
    try {
      return await transfer(AbortSignal.any([deadline,AbortSignal.timeout(90000)]))
    } catch(e) {
      const code=failureCode(e)
      if(deadline.aborted) throw Error('file_timeout')
      if(attempt>=pauses.length || !['file_connection','file_timeout','file_dns'].includes(code)) throw Error(code)
      await wait(pauses[attempt],undefined,{signal:deadline}).catch(()=>{throw Error('file_timeout')})
    }
  }
}
export async function download(folder,s,url) {
  if(s.offline||!s.plans?.some(x=>x.proof==='files')) throw Error('protected')
  const file=await retryTransfer(signal=>fetchFile(url,4,signal))
  try {return persist(folder,s.files??=[],file)}
  catch(e){throw Error(failureCode(e))}
}
export function manifest(files=[]){
  return files.map((f,i)=>[i+1,f.name,f.bytes+' bytes',f.url.slice(0,270)].join(' ')).join('\n')
}
