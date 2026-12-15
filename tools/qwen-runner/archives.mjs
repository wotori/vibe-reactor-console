// Streaming for explicitly requested disc images. Keep the remote archive
// sealed. A crash may leave a private partial, never a published short file.
import {openSync,closeSync,readSync,writeSync,fstatSync,constants,lstatSync,linkSync,unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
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

export function archiveType(fd,size) {
  if(size<32||size>discLimit)throw Error('file_size')
  const header=read(fd,0,32)
  if(header.subarray(0,6).toString('hex')==='377abcaf271c'){
    const offset=Number(header.readBigUInt64LE(12))+32
    const length=Number(header.readBigUInt64LE(20))
    if(crc32(header.subarray(12))===header.readUInt32LE(8) && length>0 && length<=4*1024**2 &&
       offset+length===size && crc32(read(fd,offset,length))===header.readUInt32LE(28))return '7z'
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
  if([401,403,407,429].includes(statusCode))throw Error('file_access')
  if(!Number.isSafeInteger(remaining)||remaining<=0||start+remaining>discLimit)throw Error('file_size')
  if(start?statusCode!==206||headers['content-range']!=='bytes '+start+'-'+(start+remaining-1)+'/'+(start+remaining):statusCode!==200)throw Error('navigation')
  if(!/^application\/(zip|x-7z-compressed|octet-stream|x-zip-compressed)(;|$)/i.test(headers['content-type']||''))throw Error('file_type')
  return start+remaining
}

export async function streamDisc(folder,files,url,request,progress) {
  if(!discPage(url))throw Error('protected')
  const part=join(folder,'.'+digest(url)+'.part')
  const fd=openSync(part,constants.O_RDWR|constants.O_CREAT|constants.O_NOFOLLOW|constants.O_NONBLOCK,0o600)
  let discard=false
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
      for await(const chunk of response){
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
      if(!response.complete||pos!==total||fstatSync(fd).size!==total)throw Error('file_size')
      discard=true
      const ext=archiveType(fd,total)
      const sha=diskHash(part,total)
      if(files.some(f=>f.sha===sha))throw Error('duplicate')
      if(used()+total>cap)throw Error('file_size')
      const name=sha.slice(0,20)+'.'+ext
      const path=join(folder,name)
      try{linkSync(part,path)}catch(e){
        if(e.code!=='EEXIST'||!lstatSync(path).isFile()||diskHash(path,total)!==sha)throw Error('protected')
      }
      const record={name,sha,bytes:total,url}
      files.push(record)
      return record
    }finally{response.destroy()}
  }finally{
    progress?.(0,0)
    closeSync(fd)
    if(discard)unlinkSync(part)
  }
}
