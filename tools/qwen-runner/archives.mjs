// Streaming for explicitly requested disc images. Keep the remote archive
// sealed. A crash may leave a private partial, never a published short file.
import {openSync,closeSync,readSync,writeSync,fstatSync,constants,lstatSync,linkSync,unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {createHash,randomBytes} from 'node:crypto'
import {crc32} from 'node:zlib'
import {gamePage,zipEnvelope} from './delayed.mjs'

export const discPage=url=>gamePage(url)&&url.includes('/playstation-rom-')
export const discLimit=1024**3
const cap=24*discLimit
const digest=x=>createHash('sha256').update(x).digest('hex')

function read(fd,start,n) {
  const data=Buffer.alloc(n)
  if(readSync(fd,data,0,n,start)!==n)throw Error('file_size')
  return data
}

export function diskHash(path,bytes) {
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
  try {
    const st=fstatSync(fd)
    if(!st.isFile()||st.size!==bytes)throw Error('file_size')
    const hash=createHash('sha256')
    const buf=Buffer.alloc(1024**2)
    for(let n=0;n<bytes;){
      const got=readSync(fd,buf,0,Math.min(bytes-n,buf.length),n)
      if(!got)throw Error('file_size')
      hash.update(buf.subarray(0,got))
      n+=got
    }
    return hash.digest('hex')
  }finally{closeSync(fd)}
}

// Single-volume RAR 4. Walk only bounded headers, skipping packed bodies.
// Reject encrypted headers, split volumes and truncated or unknown records.
function rarEnvelope(fd,size){
  let offset=7,files=0
  for(let i=0;i<4096 && offset+7<=size;i++){
    const prefix=read(fd,offset,7)
    const type=prefix[2],flags=prefix.readUInt16LE(3),length=prefix.readUInt16LE(5)
    if(length<7||offset+length>size||type<0x73||type>0x7b)return false
    const header=read(fd,offset,length)
    if((crc32(header.subarray(2))&65535)!==header.readUInt16LE(0))return false
    if(i===0 && (type!==0x73||length<13||flags&0x81))return false
    if(type===0x7b)return files>0 && !(flags&1) && offset+length===size
    if(type===0x74){
      if(length<32||!(flags&0x8000)||flags&7)return false
      if((flags&0x100) && (length<40||header.readUInt32LE(32)))return false
      files++
    }
    if(flags&0x8000){
      if(length<11)return false
      offset+=header.readUInt32LE(7)
    }
    offset+=length
  }
  return false
}

export function archiveType(fd,size) {
  if(size<32||size>discLimit)throw Error('file_size')
  const header=read(fd,0,32)
  if(/^\s*(?:<!doctype html|<html)/i.test(header.toString('latin1'))){
    const page=read(fd,0,Math.min(size,4096)).toString('latin1')
    throw Error(/\b404\b[\s\S]{0,80}not found/i.test(page)?'file_missing':'file_page')
  }
  if(header.subarray(0,7).toString('hex')==='526172211a0700' && rarEnvelope(fd,size))return 'rar'
  if(header.subarray(0,6).toString('hex')==='377abcaf271c'){
    const offset=Number(header.readBigUInt64LE(12))+32
    const length=Number(header.readBigUInt64LE(20))
    // Some 7z producers append a fixed 38-byte record after the next header.
    const padding=size-offset-length
    const trailer=padding===38 && read(fd,size-18,18).equals(Buffer.from('\x01torrent7z_0.9beta'))
    if(crc32(header.subarray(12))===header.readUInt32LE(8) && length>0 && length<=4*1024**2 &&
       (padding===0||trailer) && crc32(read(fd,offset,length))===header.readUInt32LE(28))return '7z'
  }
  if(header.readUInt32LE(0)===0x04034b50){
    const n=Math.min(size,65557)
    const tail=read(fd,size-n,n)
    if(zipEnvelope(tail,size,position=>read(fd,position,4).readUInt32LE(0)))return 'zip'
  }
  throw Error('file_type')
}

export function transferSize(response,start){
  const {statusCode,headers}=response
  const remaining=Number(headers['content-length'])
  if([404,410].includes(statusCode))throw Error('file_missing')
  if([401,403,407,429].includes(statusCode))throw Error('file_access')
  if(!Number.isSafeInteger(remaining)||remaining<=0||start+remaining>discLimit)throw Error('file_size')
  if(start?statusCode!==206||headers['content-range']!=='bytes '+start+'-'+(start+remaining-1)+'/'+(start+remaining):statusCode!==200)throw Error('navigation')
  if(!/^application\/(zip|x-7z-compressed|x-rar-compressed|vnd[.]rar|octet-stream|x-zip-compressed)(;|$)/i.test(headers['content-type']||''))throw Error('file_type')
  return start+remaining
}

// Only use parallel ranges on a single resumed download. Keep the same
// three-transfer budget as the queue, and commit contiguous data in order.
async function segment(request,start,end,total,tag) {
  const r=await request(start,end,tag)
  try{
    if([401,403,407,429].includes(r.statusCode))throw Error('file_access')
    if(r.statusCode!==206 || r.headers.etag!==tag ||
       r.headers['content-range']!=='bytes '+start+'-'+end+'/'+total ||
       Number(r.headers['content-length'])!==end-start+1)throw Error('navigation')
    const data=Buffer.alloc(end-start+1)
    let offset=0
    for await(const chunk of r){
      if(offset+chunk.length>data.length)throw Error('file_size')
      offset+=chunk.copy(data,offset)
    }
    if(offset!==data.length||!r.complete)throw Error('file_connection')
    return data
  }finally{r.destroy()}
}
async function* ranges(request,start,total,tag) {
  const size=4*1024**2
  while(start<total){
    const batch=[]
    while(batch.length<3 && start<total){
      const end=Math.min(total,start+size)-1
      batch.push(segment(request,start,end,total,tag))
      start=end+1
    }
    const results=await Promise.allSettled(batch)
    const denied=results.find(x=>x.reason?.message==='file_access')
    if(denied)throw denied.reason
    for(const item of results){
      if(item.status==='rejected')throw item.reason
      yield item.value
    }
  }
}

export async function streamDisc(folder,files,url,request,progress,chooseRanges) {
  if(!discPage(url))throw Error('protected')
  return streamArchive(folder,files,url,request,progress,chooseRanges)
}

// Form downloads are one-shot and may never be resumed with old tokens.
export function streamFormZip(folder,files,url,request,progress){
  return streamArchive(folder,files,url,request,progress,null,true)
}
async function streamArchive(folder,files,url,request,progress,chooseRanges,form=false){
  const part=join(folder,'.'+(form?randomBytes(16).toString('hex')+'.zip':digest(url))+'.part')
  const fd=openSync(part,constants.O_RDWR|constants.O_CREAT|(form?constants.O_EXCL:0)|constants.O_NOFOLLOW|constants.O_NONBLOCK,0o600)
  let discard=form
  try{
    const stat=fstatSync(fd)
    if(!stat.isFile()||stat.nlink!==1||stat.mode&0o077||stat.size>discLimit)throw Error('protected')
    let start=stat.size
    let response=await request(start)
    try{
      if(start && [416,200].includes(response.statusCode)){
        if(response.statusCode===416){
          response.destroy()
          response=await request(0)
        }
        start=0
      }
      const total=transferSize(response,start)
      const used=()=>files.reduce((n,f)=>n+f.bytes,0)
      if(used()+total>cap)throw Error('file_size')
      let pos=start
      progress?.(pos,total)
      const tag=response.headers.etag
      const split=start>0 && total-start>12*1024**2 && /^"[^"\r\n]{1,128}"$/.test(tag) &&
        await chooseRanges?.(start,total)
      if(split)response.destroy()
      const chunks=split?ranges(request,start,total,tag):response
      for await(const chunk of chunks){
        if(pos+chunk.length>total)throw Error('file_size')
        let off=0
        while(off<chunk.length){
          const n=writeSync(fd,chunk,off,chunk.length-off,pos)
          if(!n)throw Error('file_storage')
          pos+=n
          off+=n
        }
        progress?.(pos,total)
      }
      if((!split&&!response.complete)||pos!==total||fstatSync(fd).size!==total)throw Error('file_size')
      discard=true
      const ext=archiveType(fd,total)
      if(form && ext!=='zip')throw Error('file_type')
      const sha=diskHash(part,total)
      if(files.some(f=>f.sha===sha))throw Error('duplicate')
      if(used()+total>cap)throw Error('file_size')
      const name=sha.slice(0,20)+'.'+ext
      const path=join(folder,name)
      try{linkSync(part,path)}catch(e){
        if(e.code!=='EEXIST'||!lstatSync(path).isFile()||diskHash(path,total)!==sha)throw Error('protected')
      }
      const record={name,sha,bytes:total,url}
      if(form)record.formZip=true
      files.push(record)
      return record
    }finally{response.destroy()}
  }finally{
    progress?.(0,0)
    closeSync(fd)
    if(discard)unlinkSync(part)
  }
}
