// Only observed text can become a source. No model-supplied citations are inserted here.
export function recordPage(s,offset=0) {
  const p=s.page
  if(!p?.text||!p.url?.startsWith('https://')||p.status<200||p.status>=300||p.status===202) return
  if(!Number.isInteger(offset)||offset<0) return
  const text=p.text.slice(offset,offset+5200).trim()
  if(!text) return
  s.sources??=[]
  if(s.sources.some(x=>x.url===p.url&&x.text===text)) return
  s.sources.push({id:(s.sourceIndex=(s.sourceIndex||0)+1),url:p.url.slice(0,1500),title:p.title.slice(0,160),text,step:s.step})
  if(s.sources.length>60) s.sources.shift()
}
export const normal=text=>text.replace(/\s+/gu,' ').trim()
export function matches(text,quote) {
  const needle=normal(quote)
  return needle.length>0&&normal(text).includes(needle)
}
export function snippets(s,topic,limit=5) {
  const terms=[...new Set(topic.toLowerCase().match(/[\p{L}\d]{3,}/gu)||[])].slice(0,130)
  return (s.sources||[]).map(src=>{
    const haystack=src.text.toLowerCase()
    const pos=terms.map(t=>haystack.indexOf(t)).filter(x=>x>=0)
    const start=Math.max(0,(pos.find(i=>i>100)??pos[0]??0)-180)
    return {src,score:pos.length,start}
  }).sort((a,b)=>b.score-a.score||b.src.id-a.src.id).slice(0,limit)
    .map(({src,start})=>'['+src.id+'] '+src.title+' '+src.url.slice(0,220)+'\n'+src.text.slice(start,start+680)).join('\n')
}
