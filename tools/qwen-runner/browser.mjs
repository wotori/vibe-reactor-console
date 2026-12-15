import {assist,inspectChallenge,verificationPost} from './challenge.mjs'
import {createRequire} from 'node:module'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {createServer} from 'node:http'
import {connect, isIPv4, BlockList} from 'node:net'
import {lookup} from 'node:dns/promises'
import {setTimeout as delay} from 'node:timers/promises'

const require = createRequire(import.meta.url)
function installedBrowser() {
  for (const path of ['playwright-core',join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core')]) {
    try { return require(path).chromium } catch {}
  }
  throw Error('missing_browser')
}
const excluded = new BlockList()
for (const subnet of ['0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8',
  '169.254.0.0/16','172.16.0.0/12','192.0.0.0/24','192.0.2.0/24','192.88.99.0/24',
  '192.168.0.0/16','198.18.0.0/15','198.51.100.0/24','203.0.113.0/24','224.0.0.0/3']) {
  const [ip,n] = subnet.split('/')
  excluded.addSubnet(ip, Number(n))
}
export const external = ip => isIPv4(ip) && !excluded.check(ip)
export function validURL(value) {
  try {
    const u = new URL(value)
    return u.protocol === 'https:' && !u.port && !u.username && !u.password &&
      u.hostname.includes('.') && !/(^|\.)(local|localhost|internal|lan|home|arpa)\.?$/i.test(u.hostname) &&
      (!isIPv4(u.hostname) || external(u.hostname))
  } catch { return false }
}

export function publicURL(value){
  if(typeof value!=='string'||!value.startsWith('https://')||/[\s\\\x00-\x1f]/.test(value))return false
  if(!validURL(value)||value.length>4096) return false
  try{
    const u=new URL(value)
    if(/(?:\/users\/|[^\s\/@]+@[^\s\/@]+\.[a-z]+)/i.test(decodeURIComponent(value)))return false
    if(/[?&](?:access_token|password|secret|session|auth|api_key|key|token|signature|x-amz-signature)=/i.test(decodeURIComponent(u.search)))return false
    return !/(?:[/?&=])(delete|remove|destroy|erase|wipe|formatdisk|revoke|unsubscribe|logout|purchase|pay|checkout|confirm|send|submit|subscribe|order|login|signout|upload)(?:[/?&=#]|$)/i.test(decodeURIComponent(value))
  }catch{return false}
}

// Evaluated in the isolated browser. Never accept selectors, script or form
// data from the model. Recheck the same handle immediately before clicking.
function controlLabel(el) {
  if(el.form||el.closest('a,form,[role=form],[inert],[aria-disabled=true],[aria-hidden=true]')||
     el.matches(':disabled,[formaction]')||!el.checkVisibility({opacityProperty:true,visibilityProperty:true}))return ''
  const label=(el.innerText||el.getAttribute('aria-label')||el.title||'').trim().replace(/\s+/g,' ')
  if(!label||label.length>96||/pay|buy|order|delete|remove|upload|send|subscribe|login|register|sign[ -]?in|confirm|install|purchase|cart|checkout|verify|captcha|удал|купить|оплат|войти|отправ|подпис|установ|支付|购买|登录/i.test(label))return ''
  return /\b(?:download|save|get file|show more|load more|expand|next|mirror|export)\b|скачать|загрузить|сохранить|показать ещё|далее|下载|展开|更多/i.test(label)?label:''
}
const controls='button,[role=button]'
const blockedStatus=status=>[401,403,407,429].includes(status)

// Resolve each tunnel once, check the address and connect to that address directly.
async function tunnel() {
  // Some macOS VPNs use the benchmarking range as a virtual DNS pool.
  const virtualDNS = await lookup('example.com',{family:4}).then(x=>x.address.startsWith('198.18.')).catch(()=>false)
  const server = createServer((req,res) => res.writeHead(403).end())
  const sockets = new Set()
  server.on('connection', s => {
    sockets.add(s)
    s.on('close',()=>sockets.delete(s))
    s.on('error',()=>s.destroy())
  })
  server.on('connect',async (req,client,head)=>{
    try {
      if (!/^[a-z0-9.-]+:443$/i.test(req.url) || !validURL('https://'+req.url)) return client.destroy()
      const {address} = await lookup(req.url.slice(0,-4),{family:4})
      const virtual=virtualDNS && address.startsWith('198.18.') && !isIPv4(req.url.slice(0,-4))
      if ((!external(address) && !virtual) || client.destroyed) return client.destroy()
      const remote = connect(443,address,()=>{
        client.write('HTTP/1.1 200 Connection Established\r\n\r\n')
        if(head.length) remote.write(head)
        client.pipe(remote).pipe(client)
      })
      remote.setTimeout(30000,()=>remote.destroy())
      remote.on('error',()=>remote.destroy())
      remote.on('close',()=>client.destroy())
      client.on('close',()=>remote.destroy())
    } catch { client.destroy() }
  })
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
  return {url:'http://127.0.0.1:'+server.address().port, close(){
    for(const s of sockets) s.destroy()
    server.close()
  }}
}

export function searchURL(arg) {
  const match = /^(google|bing|ddg|brave)\s+(.+)$/is.exec(arg.trim())
  const name = match?.[1].toLowerCase() || 'ddg'
  const query = (match?.[2] || arg).trim()
  if (!query || query.length>220 || /[\r\n]/.test(query)) throw Error('bad_search')
  return ({google:'https://www.google.com/search?q=',bing:'https://www.bing.com/search?q=',
    brave:'https://search.brave.com/search?q=',ddg:'https://html.duckduckgo.com/html/?q='})[name]+encodeURIComponent(query)
}

export class Reader {
  constructor(report=()=>{}) {
    this.visible=false
    this.report=report
    this.skipped=new Set()
    this.verificationOrigin=null
  }
  async windowState(windowState) {
    await this.cdp.send('Browser.setWindowBounds',{windowId:this.windowId,bounds:{windowState}})
    if(windowState==='normal') await this.page.bringToFront()
  }
  async setVisible(on,cached) {
    this.visible=on
    if(this.verificationOrigin) return
    if(on && cached && !this.page && !this.opening) {
      await this.init()
      if(this.page.url()==='about:blank'){
        await this.page.evaluate(({title,text})=>{
          document.title='Qwen · сохранённая страница'
          const label=document.createElement('strong')
          label.textContent='Сохранённый текст страницы · '+title
          const body=document.createElement('main')
          body.style.cssText='white-space:pre-wrap;line-height:1.55;max-width:820px;margin:20px auto'
          body.textContent=text
          document.body.style.cssText='font:16px system-ui;padding:24px'
          document.body.replaceChildren(label,body)
        },{title:cached.title,text:cached.text})
      }
    }
    if(!this.cdp||this.page?.isClosed()) return
    await this.windowState(on?'normal':'minimized')
  }
  async showOffset(offset) {
    if(!this.visible||!this.page||this.verificationOrigin) return
    await this.page.evaluate(position=>{
      const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
      let node,total=0
      while((node=walker.nextNode())){
        const el=node.parentElement
        if(!el?.getClientRects().length||['SCRIPT','STYLE','NOSCRIPT'].includes(el.tagName)) continue
        if(total+node.length>position){
          const range=document.createRange()
          range.setStart(node,Math.max(0,position-total))
          range.collapse(true)
          window.scrollBy(0,range.getBoundingClientRect().top-110)
          break
        }
        total+=node.length
      }
    },offset).catch(()=>{})
  }
  async init() {
    if(!this.opening) this.opening=this.launch().finally(()=>{this.opening=null})
    return this.opening
  }
  async launch() {
    if (this.browser?.isConnected() && this.page && !this.page.isClosed()) return
    await this.close()
    const chromium=installedBrowser()
    this.proxy=await tunnel()
    this.browser=await chromium.launch({channel:'chrome',chromiumSandbox:true,headless:false,
      proxy:{server:this.proxy.url,bypass:'<-loopback>'},
      args:[...(this.visible?[]:['--start-minimized']),'--disable-quic','--disable-background-networking','--force-webrtc-ip-handling-policy=disable_non_proxied_udp']})
    this.context=await this.browser.newContext({acceptDownloads:false, serviceWorkers:'block',
      permissions:[], viewport:{width:1280,height:960}})
    await this.context.routeWebSocket('**/*',ws=>ws.close())
    await this.context.route('**/*',route=>{
      const req=route.request()
      // A timed button can try to navigate directly to a file. Present
      // that destination to the model before making a separate bounded GET.
      if(this.capture && req.isNavigationRequest() && req.frame()===this.page.mainFrame()){
        if(req.method()==='GET' && publicURL(req.url()))this.proposed??=req.url()
        // 204 leaves the current document and its timer alive in Chrome.
        return route.fulfill({status:204})
      }
      const methodOk=['GET','HEAD'].includes(req.method()) ||
        (req.method()==='POST' && this.verificationOrigin && this.page &&
        new URL(this.page.url()).origin===this.verificationOrigin && verificationPost(req.url(),this.verificationOrigin))
      const ok=methodOk && validURL(req.url()) &&
        (!(this.capture || req.isNavigationRequest()) || !!this.verificationOrigin || publicURL(req.url())) &&
        !['media','ping','eventsource'].includes(req.resourceType())
      return ok ? route.continue() : route.abort()
    })
    this.page=await this.context.newPage()
    this.context.on('page',p=>{if (p!==this.page) p.close().catch(()=>{})})
    this.page.on('dialog',d=>d.dismiss().catch(()=>{}))
    // Some buttons create an <a download> instead of navigating. Browser
    // downloads stay disabled. Only expose the vetted URL as a new choice.
    this.page.on('download',download=>{
      if(this.capture && publicURL(download.url()))this.proposed??=download.url()
    })
    this.page.setDefaultTimeout(12000)
    this.cdp=await this.context.newCDPSession(this.page)
    this.windowId=(await this.cdp.send('Browser.getWindowForTarget')).windowId
    await this.windowState(this.visible?'normal':'minimized')
    this.page.on('response',response=>{
      const request=response.request()
      if(!this.capture && request.isNavigationRequest() && request.frame()===this.page.mainFrame()) this.mainStatus=response.status()
    })
  }
  async open(url) {
    if (!publicURL(url)) throw Error('invalid_url')
    this.capture=false
    this.proposed=null
    await this.init()
    let response
    this.mainStatus=0
    try {
      response=await this.page.goto(url,{waitUntil:'domcontentloaded',timeout:25000})
    } catch {
      if (this.page.url()!==url || !await this.page.locator('body').count()) throw Error('navigation')
    }
    await delay(650)
    const p = this.page
    const host=new URL(p.url()).hostname
    const handled=await assist({
      detect:async()=>{
        if(p.isClosed()||!validURL(p.url())) throw Error('challenge')
        try {
          if(this.verificationOrigin && await p.evaluate(()=>document.readyState==='loading'||!document.body?.innerText.trim())) return 'passive'
          return await inspectChallenge(p)
        } catch {throw Error('challenge')}
      },
      reveal:async()=>{
        if(!validURL(p.url()) || this.skipped.has(host)) throw Error('challenge')
        await this.windowState('normal')
        this.verificationOrigin=new URL(p.url()).origin
      },
      hide:async()=>{
        this.verificationOrigin=null
        await this.windowState(this.visible?'normal':'minimized').catch(()=>{})
      },
      report:this.report
    }).catch(e=>{
      if(e.message==='challenge') this.skipped.add(host)
      throw e
    })
    return this.snapshot(handled ? this.mainStatus : response?.status()||this.mainStatus)
  }
  async interact(previous,action,id) {
    const p=this.page
    if(!p||p.isClosed()||this.verificationOrigin||p.url()!==previous.url||!publicURL(p.url()))throw Error('navigation')
    if(blockedStatus(this.mainStatus))throw Error('file_access')
    if(await inspectChallenge(p)!=='clear')throw Error('challenge')
    if(action==='click'){
      const item=previous.buttons?.[id-1]
      if(!item||!Number.isInteger(id)||!Number.isInteger(item.index)||item.index<0||item.index>=80)throw Error('link')
      const el=await p.locator(controls).nth(item.index).elementHandle({timeout:1600})
      try {
        const label=await el.evaluate(controlLabel)
        if(!label||label!==item.name||p.url()!==previous.url)throw Error('link')
        this.capture=true
        this.proposed=null
        await el.click({timeout:4000})
      } finally {await el.dispose()}
      await delay(350)
    }else if(action==='wait'){
      await delay(id===10?10000:3000)
    }else throw Error('protected')
    if(!publicURL(p.url()))throw Error('navigation')
    if(blockedStatus(this.mainStatus))throw Error('file_access')
    if(await inspectChallenge(p)!=='clear')throw Error('challenge')
    return this.snapshot(this.mainStatus)
  }
  async snapshot(status) {
    const p=this.page
    const data=await p.locator('body').evaluate(body=>{
      const links=[]
      const direct=/\.(?:pdf|txt|csv|json|zip|png|jpe?g|gif|webp|mp3|mp4|m4a|ogg|flac|wav)(?:[?#]|$)/i
      const add=(url,name,file)=>{
        if(!url?.startsWith('https://')||links.some(l=>l.url===url)) return
        links.push({name:(name||new URL(url).pathname.split('/').at(-1)||'link').slice(0,125),url,file:!!file})
      }
      for(const a of body.querySelectorAll('a[href]')) {
        if(links.length>=300) break
        const name=(a.innerText||a.getAttribute('aria-label')||a.title||'').replace(/\s+/g,' ').trim()
        const file=a.hasAttribute('download')||direct.test(a.href)||/download|скачать|下载/i.test(name)
        if((name||file)&&a.getClientRects().length) add(a.href,name,file)
      }
      for(const media of body.querySelectorAll('audio[controls],video[controls],img')){
        if(links.length>=350) break
        const url=media.currentSrc||media.src
        if(!media.getClientRects().length || !direct.test(url)) continue
        if(media.tagName==='IMG' && (media.naturalWidth<300||media.naturalHeight<200)) continue
        add(url,media.alt||media.title,true)
      }
      return {title:document.title.slice(0,200),text:body.innerText.slice(0,150000),links}
    },undefined,{timeout:9000})
    const url=new URL(p.url())
    for(const key of [...url.searchParams.keys()]) if(/captcha|challenge|token|^cf_|^__cf/i.test(key)) url.searchParams.delete(key)
    data.url=url.href
    if (!validURL(data.url)) throw Error('navigation')
    data.status=status
    data.links=data.links.filter(l=>publicURL(l.url))
    if(this.proposed && !data.links.some(l=>l.url===this.proposed))
      data.links.unshift({name:'Button destination',url:this.proposed,file:true})
    data.buttons=[]
    if(!blockedStatus(status)){
      const items=p.locator(controls)
      const count=Math.min(80,await items.count())
      for(let index=0;index<count && data.buttons.length<20;index++){
        const name=await items.nth(index).evaluate(controlLabel,undefined,{timeout:800}).catch(()=>'')
        if(name)data.buttons.push({name,index})
      }
    }
    data.text=data.text.replace(/[ \t]+/g,' ').replace(/\n\s*\n/g,'\n').trim()
    return data
  }
  async close() {
    this.proxy?.close()
    try {await this.browser?.close()} catch {}
    this.proxy=null
    this.page=null
    this.cdp=null
  }
}
