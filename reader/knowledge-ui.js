'use strict'
let indexSession=null,facet='files',scope='all',wikiDefault=false,autoLinks=true,autoAssets=true
let searchJob,panelJob,searchTimer,editTimer
try{
  wikiDefault=localStorage.getItem('markbay:links')==='wiki'
  autoLinks=localStorage.getItem('markbay:rewrite')!=='off'
  autoAssets=localStorage.getItem('markbay:assets')!=='off'
}catch{}
function choiceBox(box,text,value,fn){
  const input=el('input'),label=el('label','scanCheck')
  input.type='checkbox';input.checked=value
  input.onchange=()=>fn?.(input.checked)
  label.append(input,el('span','',text));box.append(label)
  return input
}
function stopIndex(){
  indexSession?.close();indexSession=null
  searchJob?.abort();panelJob?.abort()
  clearTimeout(searchTimer);clearTimeout(editTimer)
  scope='all';facet='files';$('scopes').hidden=true;indexLabel()
}
function startIndex(data){
  const previous=indexSession,scopeId=JSON.stringify([data.repoId,data.repo,data.branch])
  stopIndex()
  const job=indexSession=new IndexSession(work,data.indexes,getFile,()=>{
    if(job!==indexSession)return
    indexLabel()
    if(job.running)return
    if($('panel').open&&!working){
      if($('panelTitle').textContent==='雙向連結'&&!panelJob)linksPanel()
      if($('panelTitle').textContent==='索引與連結設定')indexPanel()
    }
    if($('query').value||facet!=='files')layoutTree()
  })
  job.scopeId=scopeId
  if(data.repoId&&previous?.scopeId===scopeId)job.reuse(previous)
  job.start()
}
function noteChanged(f){
  clearTimeout(editTimer)
  const session=indexSession
  editTimer=setTimeout(()=>{
    if(!session||session!==indexSession)return
    session.index(f)
    if($('query').value||facet!=='files')layoutTree()
  },220)
}
function progressText(){
  const s=indexSession,total=work.notes.length
  return (s.running?'建立中':s.ready?'已完成':'未完成')+' · '+(total-s.pending.length)+' / '+total
}
function indexLabel(){
  const b=$('indexStatus')
  b.disabled=!indexSession||working
  b.textContent=indexSession?'索引　'+progressText():'索引'
  const meter=$('progressMeter')
  if(meter&&indexSession)meter.textContent=progressText()
}
function indexPanel(){
  if(!indexSession||working)return
  const s=indexSession,g=s.graph(),box=modal('索引與連結設定')
  const meter=el('strong','',progressText());meter.id='progressMeter'
  box.append(meter,hint(work.notes.length+' 篇筆記　'+work.visible.filter(f=>['image','file'].includes(f.kind)).length+' 個附件　'+g.count+' 個連結'))
  box.append(hint('GitHub 索引更新時間　'+(s.baseline?new Date(s.baseline.updated).toLocaleString('zh-TW'):'尚未儲存')+'　這次讀取 '+s.count+' 篇'))
  if(s.warning)box.append(hint(s.warning))
  for(const f of s.errors)box.append(hint('無法讀取　'+f.path))
  if(s.running)box.append(action('停止掃描',()=>s.stop()))
  else{
    addActions(box,action('增量更新',async()=>{
      if(sample){s.start();indexPanel();return}
      $('panel').close();await refresh()
    }),action('重建索引',()=>{s.start(true);indexPanel()}))
    if(s.ready&&writable()){
      box.append(action(work.dirty.length?'檢視變更與索引':'只提交索引',()=>{
        if(work.dirty.length)return changesPanel()
        message='Update Markbay indexes';confirmPush(true)
      },'primary'))
    }
  }
  box.append(button('失效或同名連結 · '+g.broken.length,()=>brokenPanel(g.broken),'links','option'))
  box.append(el('h3','','新增連結格式'))
  const select=el('select','control');select.setAttribute('aria-label','新增連結格式')
  select.add(new Option('Markdown 相對路徑','md'));select.add(new Option('Wikilinks','wiki'))
  select.value=wikiDefault?'wiki':'md'
  function store(name,value){try{localStorage.setItem('markbay:'+name,value)}catch{}}
  select.onchange=()=>{wikiDefault=select.value==='wiki';store('links',select.value)}
  box.append(select,hint('在編輯器輸入 [[ 選取筆記。變更偏好會保留原有連結格式。'))
  choiceBox(box,'搬移或改名時更新連結',autoLinks,v=>{autoLinks=v;store('rewrite',v?'on':'off')})
  choiceBox(box,'搬移筆記時帶走專屬附件',autoAssets,v=>{autoAssets=v;store('assets',v?'on':'off')})
  box.append(hint('只有提交後才將索引寫入這個 GitHub 分支。全文索引在搜尋內文或提交時載入。'))
}
$('indexStatus').onclick=indexPanel
function openResult(path,term){
  if(working)return
  if($('panel').open)$('panel').close()
  facet='files'
  if(term&&editing)dropEditor()
  go(path).then(()=>{
    if(active!==path||!term)return
    const walker=document.createTreeWalker($('page'),NodeFilter.SHOW_TEXT)
    while(walker.nextNode()){
      const n=walker.currentNode,i=n.data.toLowerCase().indexOf(term.toLowerCase())
      if(i<0)continue
      const range=document.createRange();range.setStart(n,i);range.setEnd(n,Math.min(i+term.length,n.length))
      const mark=el('mark');range.surroundContents(mark)
      for(let p=mark.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true
      mark.scrollIntoView({block:'center'});return
    }
  })
}
function linksPanel(){
  if(updating||working||!indexSession||db.exact.get(active)?.kind!=='note')return
  panelJob?.abort();panelJob=null
  const box=modal('雙向連結'),s=indexSession,g=s.graph()
  const out=g.outgoing.get(active),missing=out.filter(e=>!e.target)
  if(!s.ready){
    const meter=el('small','',progressText());meter.id='progressMeter'
    box.append(meter,action('管理索引',indexPanel))
  }
  function group(name,paths){
    const unique=[...new Set(paths)]
    box.append(el('h3','',name+' · '+unique.length))
    for(const path of unique)box.append(button(path,()=>openResult(path),db.exact.get(path).kind,'option'))
  }
  group('連到此筆記',[...g.incoming.get(active)||[]].filter(p=>p!==active))
  const linked=out.map(e=>e.target).filter(Boolean)
  group('此筆記連到',linked.filter(p=>db.exact.get(p).kind==='note'))
  group('附件',linked.filter(p=>db.exact.get(p).kind!=='note'))
  box.append(button('失效或同名連結 · '+missing.length,()=>brokenPanel(missing),'links','option'))
  const mentions=el('section')
  const show=action('尋找未連結提及',()=>{show.disabled=true;findMentions(mentions,active,s)})
  box.append(show,mentions)
}
function brokenPanel(edges){
  const box=modal('失效或同名連結')
  if(!indexSession.ready)box.append(hint('目前僅列出已完成索引的筆記。'))
  if(!edges.length)box.append(hint('沒有待處理的連結。'))
  const seen=new Set()
  for(const e of edges){
    const id=JSON.stringify([e.source,e.raw,e.wiki,e.embed])
    if(seen.has(id))continue
    seen.add(id)
    const row=el('section','problemRow')
    row.append(el('strong','',e.raw),hint(e.choices.length?'同名目標，請指定完整路徑':'找不到目標'))
    row.append(button(e.source,()=>openResult(e.source),'note','option'))
    if(e.suggest)row.append(hint('相同 Git 內容，可能已移至 '+e.suggest))
    if(canEdit())row.append(action('選擇修復目標',()=>repair(e)))
    box.append(row)
  }
}
function job(){
  panelJob?.abort();panelJob=new AbortController()
  return panelJob.signal
}
async function repair(edge){
  const box=modal('修復連結'),signal=job(),f=db.exact.get(edge.source)
  box.append(hint(edge.source+' → '+edge.raw))
  try{
    await getFile(f,signal)
    if(signal.aborted)return
    const input=el('input','control'),results=el('div')
    input.placeholder='搜尋目標檔名或路徑'
    const priority=new Set([edge.suggest,...edge.choices.map(f=>f.path)])
    const items=files.filter(f=>f.kind!=='dir').sort((a,b)=>Number(priority.has(b.path))-Number(priority.has(a.path)))
    input.oninput=()=>{
      results.replaceChildren()
      for(const target of items.filter(f=>key(f.path).includes(key(input.value))).slice(0,80)){
        results.append(button(target.path,()=>{
          const next=Knowledge.retarget(f.text,edge,target.path,db)
          previewText(f,next,'將相同連結指向 '+target.path)
        },target.kind,'option'))
      }
    }
    box.append(input,results);input.oninput();input.focus()
  }catch(e){if(!signal.aborted)block(e.message)}
}
function previewText(f,next,caption){
  const before=f.text,box=modal('確認連結變更')
  box.append(hint(f.path),hint(caption))
  if(before===next)return block('原文已改變，請重建索引後再試。')
  renderDifference(box,{...f,original:before,text:next})
  addActions(box,action('取消',()=>$('panel').close()),action('套用至草稿',()=>{
    if(!canEdit()||working||db.exact.get(f.path)!==f||f.text!==before)return block('原文已變動，請重新檢查。')
    work.update(f,next);sync();$('panel').close();reopen();toast('已更新草稿')
  },'primary'))
}
async function findMentions(box,path,s){
  const signal=job(),meter=hint(''),cancel=action('停止搜尋',()=>panelJob?.abort())
  box.append(meter,cancel)
  const names=[Knowledge.name(path),...s.rows.get(db.exact.get(path))?.aliases||[]]
  let count=0,done=0
  try{
    for(const f of work.notes){
      meter.textContent='尋找未連結提及　'+(++done)+' / '+work.notes.length
      if(f.path===path)continue
      const chunks=await s.chunks(f)
      if(signal.aborted)return
      if(!names.some(n=>Knowledge.possible(chunks,n)))continue
      await getFile(f,signal)
      if(signal.aborted)return
      const original=f.text
      for(const {at,label} of Knowledge.mentions(original,names)){
        const row=el('section','problemRow');count++
        row.append(button(f.path,()=>openResult(f.path,label),'note','option'),excerpt(original,label,at))
        if(canEdit())row.append(action('建立連結',()=>{
          if(original!==f.text)return block('原文已更新，請重新搜尋。')
          const link=Knowledge.link(db,f.path,path,wikiDefault,label)
          previewText(f,original.slice(0,at)+link+original.slice(at+label.length),link)
        }))
        box.append(row)
      }
    }
    meter.textContent='未連結提及 · '+count
  }catch(e){if(!signal.aborted)meter.textContent=e.message}
  finally{cancel.remove();if(signal.aborted)meter.textContent='已停止搜尋'}
}
function editPath(path,parent=dirname(path)){
  if(!canEdit())return
  const box=modal('重新命名或移動'),dir=db.dirs.has(path)
  const [input,select]=pathFields(box,parent,basename(path),dir?path:null)
  const check=choiceBox(box,'更新連入、連出及附件路徑',autoLinks)
  const assets=db.exact.get(path)?.kind==='note'?choiceBox(box,'搬移專屬附件，共用附件保留原位',autoAssets):null
  if(assets){assets.disabled=!check.checked;check.onchange=()=>assets.disabled=!check.checked}
  applyBox(box,'預覽移動',input,async()=>{
    let name=input.value.trim()
    if(!name||name.includes('/'))throw Error('請輸入有效名稱。')
    if(!dir&&/\.md$/i.test(path)&&!name.toLowerCase().endsWith('.md'))name+='.md'
    if(!dir&&name.split('.').at(-1).toLowerCase()!==path.split('.').at(-1).toLowerCase())throw Error('請保留原副檔名。')
    const to=join(select.value,name)
    if(to===path){$('panel').close();return}
    const signal=job(),s=indexSession
    const meter=hint('確認索引與檔案中…');box.append(meter)
    if(check.checked)await s.ensure()
    if(signal.aborted||s!==indexSession)return
    const graph=s.graph(),plan=Knowledge.plan(work,graph,path,to,assets?.checked,check.checked)
    if(plan.update)for(const p of plan.affected){
      await getFile(db.exact.get(p),signal)
      if(signal.aborted)return
    }
    const preview=modal('確認移動')
    preview.append(hint(path+' → '+to),el('strong','',plan.map.size+' 個項目　專屬附件 '+plan.moved.length+'　留在原處 '+plan.kept.size))
    if(!plan.update)preview.append(hint('自動更新已關閉。連結可能失效，專屬附件不會另外搬移。'))
    if(graph.broken.length)preview.append(hint('目前有 '+graph.broken.length+' 個失效或同名連結，無法判定的連結將保留原文。'))
    for(const [from,target] of plan.map)preview.append(el('div','confirmRow',from+' → '+target))
    for(const p of plan.kept)preview.append(hint('保留　'+p))
    if(plan.update){
      preview.append(el('h3','',plan.affected.size+' 篇筆記將更新 '+plan.references+' 處連結'))
      for(const p of plan.affected)preview.append(el('div','confirmRow',p))
    }
    addActions(preview,action('取消',()=>$('panel').close()),action('套用至草稿',()=>{
      if(s!==indexSession||!canEdit()||working)return
      try{
        const count=work.moveMany(plan.map,plan.update)
        $('panel').close();sync();reopen(plan.map.get(active)||(inside(active,path)?to+active.slice(path.length):active))
        toast('已暫存移動，更新 '+count+' 篇筆記的連結')
      }catch(e){block(e.message)}
    },'primary'))
  })
}
