'use strict'
function switchButtons(id,entries,current,select){
  const node=$(id)
  node.replaceChildren()
  for(const [value,label] of Object.entries(entries)){
    const b=action(label,()=>{select(value);layoutTree()},'')
    b.setAttribute('aria-pressed',String(current===value))
    node.append(b)
  }
}
function knowledgeTree(q){
  searchJob?.abort();clearTimeout(searchTimer)
  $('scopes').hidden=!q
  switchButtons('facets',{files:mbText('檔案'),tags:mbText('標籤'),props:mbText('屬性')},facet,v=>{facet=v;scope='all';$('query').value=''})
  if(!indexSession)return false
  const tree=$('tree'),s=indexSession
  if(q){
    switchButtons('scopes',{all:mbText('全部'),file:mbText('檔名'),content:mbText('內文'),tag:mbText('標籤'),prop:mbText('屬性')},scope,v=>scope=v)
    searchJob=new AbortController()
    const signal=searchJob.signal
    searchTimer=setTimeout(()=>runSearch(tree,s,Knowledge.query(q,scope),signal),160)
    return true
  }
  if(facet==='files')return false
  $('foldTree').hidden=true
  s.sync()
  const counts=new Map()
  for(const row of s.rows.values()){
    const labels=facet==='tags'?row.tags:Object.entries(row.props).flatMap(([k,v])=>v.length?v.map(x=>k+':'+x):[k])
    for(const label of new Set(labels))counts.set(label,(counts.get(label)||0)+1)
  }
  if(!s.ready)tree.append(hint(progressText()))
  if(!counts.size)tree.append(hint(mbText('目前沒有資料')))
  for(const [label,count] of [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))){
    const b=action(label,()=>{
      $('query').value=facet==='tags'?'tag:'+label:'['+label+']'
      facet='files';scope='all';layoutTree()
    },'option facet')
    b.append(el('small','',String(count)));tree.append(b)
  }
  return true
}
function excerpt(str,term,at=key(str).indexOf(term)){
  const p=el('small','excerpt')
  if(at<0||!term){p.textContent=str;return p}
  p.append((at>30?'…':'')+str.slice(Math.max(0,at-30),at),el('mark','',str.slice(at,at+term.length)),str.slice(at+term.length,at+term.length+46)+(str.length>at+term.length+46?'…':''))
  return p
}
async function runSearch(tree,s,terms,signal){
  if(signal.aborted||!terms.length)return
  const meter=el('small'),head=el('div','searchHead'),hits=el('section')
  const cancel=action(mbText('停止'),()=>{searchJob.abort();cancel.remove();meter.textContent=mbText('已停止搜尋')},'soft')
  head.append(meter,cancel);tree.replaceChildren(head,hits)
  s.sync()
  const rows=[]
  for(const f of s.work.visible){
    if(f.unused)continue
    const row=s.rows.get(f)
    const hit=Knowledge.match(f,row,terms)
    if(hit)rows.push({f,row,...hit})
  }
  rows.sort((a,b)=>b.score-a.score||a.f.path.localeCompare(b.f.path))
  let done=0,count=0,errors=0
  meter.textContent=mbText('正在搜尋…')
  for(const {f,row,needs} of rows){
    if(signal.aborted)return
    let snippet='',term=needs[0]||terms[0].q
    meter.textContent=mbText('搜尋 ')+(++done)+' / '+rows.length
    if(needs.length){
      try{
        const chunks=await s.chunks(f)
        if(signal.aborted)return
        if(!needs.every(t=>Knowledge.possible(chunks,t)))continue
        const raw=await getFile(f,signal)
        if(signal.aborted)return
        snippet=split(raw.text).body
        const lower=key(snippet)
        if(!needs.every(t=>lower.includes(t)))continue
      }catch{errors++;continue}
    }else if(row){
      snippet=[...row.headings,...row.tags,...Object.entries(row.props).map(([k,v])=>k+' '+v.join(' '))].find(x=>term&&key(x).includes(term))||''
    }
    const b=action('',()=>openResult(f.path,snippet?term:''),'result')
    b.append(excerpt(f.path,term))
    if(snippet)b.append(excerpt(snippet,term))
    if(pickedFiles&&f.kind!=='dir')pickButton(b,f)
    hits.append(b);count++
    if(count%50===0)await new Promise(r=>setTimeout(r,0))
  }
  if(signal.aborted)return
  cancel.remove()
  meter.textContent=mbText('搜尋結果 {0} 筆',count)+(errors?' · '+errors+mbText(' 篇讀取失敗'):'')+(s.ready?'':mbText(' · 索引尚未完成'))
}
