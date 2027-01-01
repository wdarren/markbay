'use strict'
let indexSession=null,facet='files',scope='all',wikiDefault=false,autoLinks=true,autoAssets=true
let searchJob,panelJob,searchTimer,editTimer
const editedNotes=new Set()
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
  editedNotes.clear()
  pickedFiles=pickAnchor=null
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
    if(work.checkImages()){layoutTree();status()}
    if($('panel').open&&!working){
      if($('panelTitle').textContent===mbText('雙向連結')&&!panelJob)linksPanel()
      if($('panelTitle').textContent===mbText('索引與連結設定'))indexPanel()
    }
    if($('query').value||facet!=='files')layoutTree()
  })
  job.scopeId=scopeId
  if(data.repoId&&previous?.scopeId===scopeId)job.reuse(previous)
  job.start()
}
function noteChanged(f){
  editedNotes.add(f)
  clearTimeout(editTimer)
  const session=indexSession
  editTimer=setTimeout(()=>{
    if(!session||session!==indexSession)return
    for(const note of editedNotes)if(db.exact.get(note.path)===note)session.index(note)
    editedNotes.clear()
    if($('query').value||facet!=='files')layoutTree()
  },220)
}
function progressText(){
  const s=indexSession,total=work.notes.length
  return (s.running?mbText('建立中'):s.ready?mbText('已完成'):mbText('未完成'))+' · '+(total-s.pending.length)+' / '+total
}
function indexLabel(){
  const b=$('indexStatus')
  b.disabled=!indexSession||working
  b.textContent=indexSession?mbText('索引　')+progressText():mbText('索引')
  const meter=$('progressMeter')
  if(meter&&indexSession)meter.textContent=progressText()
}
function indexPanel(){
  if(!indexSession||working)return
  const s=indexSession,g=s.graph(),box=modal(mbText('索引與連結設定'))
  const meter=el('strong','',progressText());meter.id='progressMeter'
  box.append(meter,hint(mbText('{0} 篇筆記 · {1} 個附件 · {2} 個連結',work.notes.length,work.visible.filter(f=>!f.unused&&['image','file'].includes(f.kind)).length,g.count)))
  box.append(hint(mbText('GitHub 索引更新時間　{0}　這次讀取 {1} 篇',s.baseline?new Date(s.baseline.updated).toLocaleString(mbText.locale()):mbText('尚未儲存'),s.count)))
  if(s.warning)box.append(hint(s.warning))
  for(const f of s.errors)box.append(hint(mbText('無法讀取　')+f.path))
  if(s.running)box.append(action(mbText('停止掃描'),()=>s.stop()))
  else{
    addActions(box,action(mbText('增量更新'),async()=>{
      if(sample){s.start();indexPanel();return}
      $('panel').close();await refresh()
    }),action(mbText('重建索引'),()=>{s.start(true);indexPanel()}))
    if(pendingHead)box.append(checkLastCommit())
    else if(s.ready&&writable()){
      box.append(action(work.dirty.length?mbText('檢視變更與索引'):mbText('只提交索引'),()=>{
        if(work.dirty.length)return changesPanel()
        message='Update Markbay indexes';confirmPush(true)
      },'primary'))
    }
  }
  box.append(button(mbText('失效或同名連結 · ')+g.broken.length,()=>brokenPanel(g.broken),'links','option'))
  if(canEdit())templateFields(box)
  box.append(el('h3','',mbText('新增連結格式')))
  const select=el('select','control');select.setAttribute('aria-label',mbText('新增連結格式'))
  select.add(new Option(mbText('Markdown 相對路徑'),'md'));select.add(new Option('Wikilinks','wiki'))
  select.value=wikiDefault?'wiki':'md'
  function store(name,value){try{localStorage.setItem('markbay:'+name,value)}catch{}}
  select.onchange=()=>{wikiDefault=select.value==='wiki';store('links',select.value)}
  box.append(select,hint(mbText('在編輯器輸入 [[ 選取筆記。變更偏好會保留原有連結格式。')))
  choiceBox(box,mbText('搬移或改名時更新連結'),autoLinks,v=>{autoLinks=v;store('rewrite',v?'on':'off')})
  choiceBox(box,mbText('搬移筆記時帶走專屬附件'),autoAssets,v=>{autoAssets=v;store('assets',v?'on':'off')})
  box.append(hint(mbText('只有提交後才將索引寫入這個 GitHub 分支。全文索引在搜尋內文或提交時載入。')))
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
  const box=modal(mbText('雙向連結')),s=indexSession,g=s.graph()
  const out=g.outgoing.get(active),missing=out.filter(e=>!e.target)
  if(!s.ready){
    const meter=el('small','',progressText());meter.id='progressMeter'
    box.append(meter,action(mbText('管理索引'),indexPanel))
  }
  function group(name,paths){
    const unique=[...new Set(paths)]
    box.append(el('h3','',name+' · '+unique.length))
    for(const path of unique)box.append(button(path,()=>openResult(path),db.exact.get(path).kind,'option'))
  }
  group(mbText('連到此筆記'),[...g.incoming.get(active)||[]].filter(p=>p!==active))
  const linked=out.map(e=>e.target).filter(Boolean)
  group(mbText('此筆記連到'),linked.filter(p=>db.exact.get(p).kind==='note'))
  group(mbText('附件'),linked.filter(p=>db.exact.get(p).kind!=='note'))
  box.append(button(mbText('失效或同名連結 · ')+missing.length,()=>brokenPanel(missing),'links','option'))
  const mentions=el('section')
  const show=action(mbText('尋找未連結提及'),()=>{show.disabled=true;findMentions(mentions,active,s)})
  box.append(show,mentions)
}
function brokenPanel(edges){
  const box=modal(mbText('失效或同名連結'))
  if(!indexSession.ready)box.append(hint(mbText('目前僅列出已完成索引的筆記。')))
  if(!edges.length)box.append(hint(mbText('沒有待處理的連結。')))
  const seen=new Set()
  for(const e of edges){
    const id=JSON.stringify([e.source,e.raw,e.wiki,e.embed])
    if(seen.has(id))continue
    seen.add(id)
    const row=el('section','problemRow')
    row.append(el('strong','',e.raw),hint(e.choices.length?mbText('同名目標，請指定完整路徑'):mbText('找不到目標')))
    row.append(button(e.source,()=>openResult(e.source),'note','option'))
    if(e.suggest)row.append(hint(mbText('相同 Git 內容，可能已移至 ')+e.suggest))
    if(canEdit())row.append(action(mbText('選擇修復目標'),()=>repair(e)))
    box.append(row)
  }
}
function job(){
  panelJob?.abort();panelJob=new AbortController()
  return panelJob.signal
}
async function repair(edge){
  const box=modal(mbText('修復連結')),signal=job(),f=db.exact.get(edge.source)
  box.append(hint(edge.source+' → '+edge.raw))
  try{
    await getFile(f,signal)
    if(signal.aborted)return
    const input=el('input','control'),results=el('div')
    input.placeholder=mbText('搜尋目標檔名或路徑')
    const priority=new Set([edge.suggest,...edge.choices.map(f=>f.path)])
    const items=files.filter(f=>f.kind!=='dir').sort((a,b)=>Number(priority.has(b.path))-Number(priority.has(a.path)))
    input.oninput=()=>{
      results.replaceChildren()
      for(const target of items.filter(f=>key(f.path).includes(key(input.value))).slice(0,80)){
        results.append(button(target.path,()=>{
          const next=Knowledge.retarget(f.text,edge,target.path,db)
          previewText(f,next,mbText('將相同連結指向 ')+target.path)
        },target.kind,'option'))
      }
    }
    box.append(input,results);input.oninput();input.focus()
  }catch(e){if(!signal.aborted)block(e.message)}
}
function previewText(f,next,caption){
  const before=f.text,box=modal(mbText('確認連結變更'))
  box.append(hint(f.path),hint(caption))
  if(before===next)return block(mbText('原文已改變，請重建索引後再試。'))
  renderDifference(box,{...f,original:before,text:next})
  addActions(box,action(mbText('取消'),()=>$('panel').close()),action(mbText('套用至草稿'),()=>{
    if(!canEdit()||working||db.exact.get(f.path)!==f||f.text!==before)return block(mbText('原文已變動，請重新檢查。'))
    work.update(f,next);sync();$('panel').close();reopen();toast(mbText('已更新草稿'))
  },'primary'))
}
async function findMentions(box,path,s){
  const signal=job(),meter=hint(''),cancel=action(mbText('停止搜尋'),()=>panelJob?.abort())
  box.append(meter,cancel)
  const names=[Knowledge.name(path),...s.rows.get(db.exact.get(path))?.aliases||[]]
  let count=0,done=0
  try{
    for(const f of work.notes){
      meter.textContent=mbText('尋找未連結提及　')+(++done)+' / '+work.notes.length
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
        if(canEdit())row.append(action(mbText('建立連結'),()=>{
          if(original!==f.text)return block(mbText('原文已更新，請重新搜尋。'))
          const link=Knowledge.link(db,f.path,path,wikiDefault,label)
          previewText(f,original.slice(0,at)+link+original.slice(at+label.length),link)
        }))
        box.append(row)
      }
    }
    meter.textContent=mbText('未連結提及 · ')+count
  }catch(e){if(!signal.aborted)meter.textContent=e.message}
  finally{cancel.remove();if(signal.aborted)meter.textContent=mbText('已停止搜尋')}
}
function editPath(path,parent=dirname(path)){
  if(!canEdit())return
  const batch=Array.isArray(path)
  const box=modal(batch?mbText('批次移動'):mbText('重新命名或移動')),dir=!batch&&db.dirs.has(path)
  let input,select
  if(batch){
    select=folderSelect(parent)
    box.append(hint(mbText('已選 {0} 個檔案',path.length)),el('label','captionLabel',mbText('所在資料夾')),select)
    select.focus()
  }else [input,select]=pathFields(box,parent,basename(path),dir?path:null)
  const check=choiceBox(box,mbText('更新連入、連出及附件路徑'),autoLinks)
  const hasNotes=(batch?path:[path]).some(p=>db.exact.get(p)?.kind==='note')
  const assets=hasNotes?choiceBox(box,mbText('搬移專屬附件，共用附件保留原位'),autoAssets):null
  if(assets){assets.disabled=!check.checked;check.onchange=()=>assets.disabled=!check.checked}
  applyBox(box,mbText('預覽移動'),input||select,async()=>{
    let to=select.value
    if(!batch){
      let name=input.value.trim()
      if(!name||name.includes('/'))throw Error(mbText('請輸入有效名稱。'))
      if(!dir&&/\.md$/i.test(path)&&!name.toLowerCase().endsWith('.md'))name+='.md'
      if(!dir&&name.split('.').at(-1).toLowerCase()!==path.split('.').at(-1).toLowerCase())throw Error(mbText('請保留原副檔名。'))
      to=join(to,name)
      if(to===path){$('panel').close();return}
    }
    const signal=job(),s=indexSession
    box.querySelector('.failure')?.remove()
    const meter=hint(mbText('確認索引與檔案中…'));meter.classList.add('moveProgress');box.append(meter)
    if(check.checked)await s.ensure()
    if(signal.aborted||s!==indexSession)return
    const graph=s.graph(),planner=batch?Knowledge.planFiles:Knowledge.plan
    const plan=planner(work,graph,path,to,assets?.checked,check.checked)
    if(plan.update)for(const p of plan.affected){
      await getFile(db.exact.get(p),signal)
      if(signal.aborted)return
    }
    const preview=modal(mbText('確認移動'))
    if(!batch)preview.append(hint(path+' → '+to))
    preview.append(el('strong','',mbText('共 {0} 個項目 · 專屬附件 {1} · 留在原處 {2}',plan.map.size,plan.moved.length,plan.kept.size)))
    if(!plan.update)preview.append(hint(mbText('自動更新已關閉。連結可能失效，專屬附件不會另外搬移。')))
    if(graph.broken.length)preview.append(hint(mbText('目前有 {0} 個失效或同名連結，無法判定的連結將保留原文。',graph.broken.length)))
    for(const [from,target] of plan.map)preview.append(el('div','confirmRow',from+' → '+target))
    for(const p of plan.kept)preview.append(hint(mbText('保留　')+p))
    if(plan.update){
      preview.append(el('h3','',mbText('將更新 {0} 篇筆記的 {1} 處連結',plan.affected.size,plan.references)))
      for(const p of plan.affected)preview.append(el('div','confirmRow',p))
    }
    addActions(preview,action(mbText('取消'),()=>$('panel').close()),action(mbText('套用至草稿'),()=>{
      if(s!==indexSession||!canEdit()||working)return
      try{
        const count=work.moveMany(plan.map,plan.update)
        if(batch)pickedFiles=pickAnchor=null
        $('panel').close();sync();reopen(plan.map.get(active)||(!batch&&inside(active,path)?to+active.slice(path.length):active))
        toast(mbText('已暫存移動，更新 {0} 篇筆記的連結',count))
      }catch(e){block(e.message)}
    },'primary'))
  })
}
