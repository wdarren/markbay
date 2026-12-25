'use strict'
const {Drafts,change,join,inside,diff}=FolioModel
let work,editing=false,working=false,sample=false,blocking=false,dragging='',message='',checkAfter='',pendingHead='',conflicts=[]
let scanController,frame,submitted=[]
const snapshot=()=>work.dirty.map(f=>[f,f.path,f.text,f.deleted,f.blob])
const unchanged=()=>submitted.length===work.dirty.length&&snapshot().every((a,i)=>a.every((v,j)=>submitted[i]?.[j]===v))
const canEdit=()=>sample||writable()
const hasDrafts=()=>!!work?.dirty.length||working
const hint=t=>el('p','explain',t)
const action=(name,fn,cls='soft')=>button(name,fn,null,cls)
const modal=title=>{const body=openPanel(title);$('panel').scrollTop=0;return body}
const folder=()=>db?.dirs.has(active)?active:dirname(active)
const addActions=(node,...items)=>{const row=el('div','actions');row.append(...items);node.append(row)}
function block(msg){
  const box=$('panelBody')
  box.querySelector('.failure')?.remove()
  box.append(el('p','failure',msg))
  box.lastChild.scrollIntoView({block:'nearest'})
}
function sync(){
  files=work.visible;db=work.db
  $('noteCount').textContent=work.notes.length
  layoutTree();status()
}
function status(){
  const count=work?.dirty.length||0
  $('dirtyN').textContent=String(count)
  $('changes').classList.toggle('pending',count>0)
  $('fastChanges').hidden=!count
  $('fastChanges').textContent=count+' 個變更'
  $('addNote').disabled=$('addFolder').disabled=!canEdit()||!work||working
  renderSelection()
  if(!work||working||updating)return
  $('status').textContent=blocking?'需處理衝突':count?'暫存於此分頁':sample?'離線範例':'已讀取 · '+lastSync
}
function resetWorking(){
  scanController?.abort();work=null;working=sample=blocking=false
  submitted=[];conflicts=[];message=checkAfter=pendingHead='';dragging=''
  $('dismiss').disabled=false
  status()
}
function receiveTree(data){
  if(sample&&hasDrafts()){toast('請先捨棄範例變更。');return false}
  if(work&&hasDrafts()){
    if(checkAfter&&checkAfter===data.sha&&unchanged()){
      toast('已確認提交成功 · '+data.sha.slice(0,7));work=null;message=''
    }else{
      conflicts=work.reconcile(data.files)
      if(conflicts.length){
        blocking=true;$('status').textContent='遠端有更新'
        $('notice').hidden=false
        $('notice').replaceChildren(el('span','','遠端已修改 '+conflicts.length+' 個相同檔案。草稿仍保留。'),action('處理衝突',conflictPanel))
        conflictPanel();return false
      }
    }
  }
  if(!work||sample||!hasDrafts())work=new Drafts(data.files)
  submitted=[];sample=blocking=false;conflicts=[];checkAfter=pendingHead=''
  return true
}
window.addEventListener('beforeunload',e=>{if(hasDrafts()){e.preventDefault();e.returnValue=true}})
function requestClose(exit){
  if(working)return block('作業進行中，請稍候。')
  const leave=async()=>{
    closeSession('已結束工作階段')
    if(!exit)return
    try{
      const res=await fetch('/auth/logout',{method:'POST',credentials:'same-origin',redirect:'error'})
      if(!res.ok)throw Error()
      location.replace('/')
    }catch{toast('無法確認登出，請重新連線後再登出。')}
  }
  if(!hasDrafts())return leave()
  const box=modal('離開前確認')
  box.append(hint('還有 '+work.dirty.length+' 個變更只存在本分頁，離開後就會清除。'))
  addActions(box,action('繼續編輯',()=>$('panel').close()),action('檢視變更',changesPanel),action('清除並離開',leave,'danger'))
}
function setupHelp(box,e){
  box.append(action('選擇儲存庫',openPicker,'primary'))
  box.append(action('先試編離線範例',startSample))
}
function startSample(){
  if(hasDrafts())return
  const demo=[['旅行/山林攝影筆記.md','---\ntags: [攝影, 山林]\n---\n# 山林攝影筆記\n\n清晨五點，山谷還浸在薄霧裡。\n\n## 光線與構圖\n\n延伸閱讀：[[行前清單]]\n\n| 時間 | 主題 |\n| --- | --- |\n| 清晨 | 雲海 |\n'],['旅行/行前清單.md','# 行前清單\n\n- 相機\n- 腳架\n\n[攝影筆記](山林攝影筆記.md)\n'],['閱讀/靈感.md','# 靈感\n\n[[山林攝影筆記#光線與構圖|取景練習]]\n']]
  ticket=identity=null;current.mode='read';sample=true;sha='';lastSync=''
  work=new Drafts(demo.map(([path,text])=>({path,size:new TextEncoder().encode(text).length,kind:'note'})))
  for(const [i,f] of work.entries.entries())f.text=f.original=demo[i][1]
  $('footLink').lastChild.textContent='範例'
  $('notice').hidden=false
  $('notice').replaceChildren(el('span','','離線範例 · 無法提交至 GitHub'),action('重新連線',refresh))
  sync();go(demo[0][0],'',false)
}
function dropEditor(){
  window.FolioBridge=null
  editing=false
  $('editorSlot').replaceChildren();$('editorSlot').hidden=true
  $('scroll').hidden=false
  $('edit').textContent='編輯';$('edit').title='編輯筆記'
  $('refs').hidden=$('edit').hidden=true
  frame=null
}
function mountEditor(f,raw=false){
  if(!canEdit())return
  disposePage()
  editing=true
  $('scroll').hidden=true;$('editorSlot').hidden=false
  $('refs').hidden=$('edit').hidden=false
  $('edit').textContent='閱讀';$('edit').title='切換到閱讀模式'
  const dir=dirname(f.path),assetDir=join(dir,'assets')
  const signal=pageCtrl.signal,cache=new Map()
  const temp=blob=>{const src=URL.createObjectURL(blob);urls.add(src);return src}
  const queue=[],runningSet=new Set()
  function pump(){
    while(queue.length&&runningSet.size<2&&!signal.aborted){
      const run=queue.shift();runningSet.add(run)
      run().finally(()=>{runningSet.delete(run);pump()})
    }
  }
  window.FolioBridge={
    current:f.path,md:f.text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n'),raw,
    notes:()=>work.notes.map(n=>({name:title(n),p:dirname(n.path),id:n.path,html:'',images:[]})),
    names:files.filter(x=>dirname(x.path)===assetDir).map(x=>basename(x.path)),
    touch:resetIdle,
    newNote:()=>addItem('note',dir),
    changes:changesPanel,
    update(md){
      if(signal.aborted||working)return
      const was=change(f)
      work.update(f,md)
      if(was!==change(f))layoutTree()
      $('info').textContent=md.replace(/\s/g,'').length.toLocaleString()+' 字元'
      status()
    },
    imagePath(ref,wiki){
      const found=resolve(db,f.path,ref,wiki)?.file
      return found?.kind==='image'?found.path:null
    },
    load(path){
      if(!cache.has(path))cache.set(path,new Promise((yes,no)=>{
        queue.push(async()=>{
          try{
            const file=db.exact.get(path)
            if(file?.kind!=='image')throw Error()
            const blob=await getFile(file,signal)
            if(!signal.aborted&&blob.size===file.size)yes(temp(blob));else no()
          }catch{no()}
        })
        pump()
      }))
      return cache.get(path)
    },
    addImage(name,blob){
      if(signal.aborted||working)return ''
      const file=work.create(join(assetDir,name),'image',blob)
      const src=temp(blob);cache.set(file.path,Promise.resolve(src))
      reveal(file.path);sync();return src
    },
    reveal(name){
      const path=join(assetDir,name)
      const row=[...$('tree').querySelectorAll('.treeItem')].find(x=>x.title===path)
      row?.scrollIntoView({block:'nearest'})
    },
    zoom:openZoom,
    jump(raw,wiki){const hit=resolve(db,f.path,raw,wiki);if(hit)followTarget(hit);else toast('找不到連結目標')}
  }
  frame=el('iframe');frame.title='圖文與 Markdown 編輯器';frame.src='/edit/index.html'
  $('editorSlot').append(frame)
  status()
}
$('edit').onclick=()=>{
  if(working||!work||updating)return
  if(!editing)mountEditor(db.exact.get(active))
  else{dropEditor();go(active,'',false)}
}
function treeActions(b,f){
  const row=el('div','treeRow')
  if(!canEdit()){row.append(b);return row}
  if(f.kind!=='dir'&&change(f)||f.kind==='dir'&&work?.dirty.some(x=>inside(x.path,f.path)))row.classList.add('touched')
  const show=()=>{if(working||updating)return;fileButtons(modal(basename(f.path)),f.path)}
  const more=button('',show,'more','rowMore')
  more.title='管理 '+basename(f.path);more.setAttribute('aria-label',more.title)
  row.oncontextmenu=e=>{e.preventDefault();show()}
  b.draggable=true
  b.ondragstart=e=>{dragging=f.path;e.dataTransfer.setData('text/plain',f.path);e.dataTransfer.effectAllowed='move'}
  b.ondragend=()=>dragging=''
  if(f.kind==='dir')dropTo(row,f.path)
  row.append(b,more);return row
}
function dropTo(row,path){
  row.ondragover=e=>{if(dragging){e.preventDefault();row.classList.add('drop')}}
  row.ondragleave=()=>row.classList.remove('drop')
  row.ondrop=e=>{
    row.classList.remove('drop')
    if(!dragging)return
    e.preventDefault();const from=dragging;dragging=''
    editPath(from,path)
  }
}
dropTo($('root'),'')
function fileButtons(box,path){
  if(!canEdit())return
  const dir=db.dirs.has(path)
  if(dir){
    box.append(button('新增筆記',()=>addItem('note',path),'note','option'))
    box.append(button('新增子資料夾',()=>addItem('dir',path),'newFolder','option'))
  }
  box.append(button('重新命名或移動',()=>editPath(path),'dir','option'))
  box.append(button('刪除'+(dir?'資料夾':'檔案'),()=>deletePath(path),'close','option remove'))
}
function pathFields(box,parent,initial,exclude){
  const input=el('input','control');input.value=initial;input.placeholder='名稱';input.autocomplete='off'
  input.setAttribute('aria-label','名稱')
  const select=el('select','control');select.setAttribute('aria-label','所在資料夾')
  for(const dir of [...db.dirs.keys()].sort()){
    if(exclude&&inside(dir,exclude))continue
    select.add(new Option(dir||'我的知識庫（根目錄）',dir))
  }
  select.value=parent
  box.append(el('label','captionLabel','名稱'),input,el('label','captionLabel','所在資料夾'),select)
  input.focus();input.select()
  return [input,select]
}
function applyBox(box,label,input,fn){
  const apply=action(label,async()=>{
    if(working)return
    try{apply.disabled=true;await fn()}catch(e){block(e.message)}finally{apply.disabled=false}
  },'primary')
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();apply.click()}}
  addActions(box,action('取消',()=>$('panel').close()),apply)
}
function addItem(kind,parent=folder()){
  if(!canEdit())return
  if(!work||working||updating)return
  const box=modal(kind==='note'?'新增筆記':'新增資料夾')
  const [input,select]=pathFields(box,parent,'')
  applyBox(box,'建立',input,async()=>{
    let name=input.value.trim()
    if(!name||name.includes('/'))throw Error('請輸入有效名稱。')
    if(kind==='note'&&!/\.md$/i.test(name))name+='.md'
    const f=work.create(join(select.value,name),kind)
    $('panel').close();sync();reveal(f.path)
    if(kind==='dir')openDirs.add(f.path)
    await go(f.path)
    if(kind==='note'&&!editing)mountEditor(f)
  })
}
$('addNote').onclick=()=>addItem('note')
$('addFolder').onclick=()=>addItem('dir')
function deletePath(path){
  if(!canEdit())return
  const box=modal('刪除前確認')
  const n=files.filter(f=>inside(f.path,path)).length
  box.append(hint('「'+path+'」共 '+n+' 個項目將列入刪除。其他筆記中的連結可能失效。'))
  addActions(box,action('取消',()=>$('panel').close()),action('列入刪除',()=>{
    work.remove(path);$('panel').close();sync()
    reopen(inside(active,path)?dirname(path):active)
  },'danger'))
}
function reopen(target=active){
  stack=stack.filter(x=>db.dirs.has(x.path)||db.exact.has(x.path))
  const p=db.dirs.has(target)||db.exact.has(target)?target:''
  go(p,'',false)
}
function unindexed(){return work.notes.filter(n=>n.text===undefined)}
async function scan(box){
  if(working)throw Error('正在掃描')
  const todo=unindexed(),total=todo.length
  if(!todo.length)return
  const abort=scanController=new AbortController()
  const progress=hint(''),cancel=action('取消掃描',()=>abort.abort())
  box.replaceChildren(progress,cancel)
  working=true;status()
  let done=0
  const worker=async()=>{
    while(todo.length&&!abort.signal.aborted){
      const f=todo.shift()
      progress.textContent='檢查筆記連結 '+done+' / '+total
      await getFile(f,abort.signal)
      done++
    }
  }
  try{
    await Promise.all([worker(),worker(),worker()])
    if(abort.signal.aborted)throw Error()
  }catch(e){
    const cancelled=abort.signal.aborted;abort.abort()
    throw Error(cancelled?'掃描已取消，未移動檔案。':'掃描未完成。'+e.message+' 已讀取的筆記會保留，可繼續掃描。')
  }finally{working=false;scanController=null;status()}
}
function editPath(path,parent=dirname(path)){
  if(!canEdit())return
  const box=modal('重新命名或移動'),dir=db.dirs.has(path)
  const [input,select]=pathFields(box,parent,basename(path),dir?path:null)
  const check=el('input');check.type='checkbox';check.checked=true
  const label=el('label','scanCheck')
  label.append(check,el('span','','掃描所有筆記並更新連結（尚有 '+unindexed().length+' 篇未讀取）'))
  box.append(label,hint('取消勾選只會更新已讀取的筆記。未載入的筆記可能留下舊連結。'))
  applyBox(box,'套用',input,async()=>{
    let name=input.value.trim()
    if(!name||name.includes('/'))throw Error('請輸入有效名稱。')
    if(!dir&&/\.md$/i.test(path)&&!name.toLowerCase().endsWith('.md'))name+='.md'
    if(!dir&&name.split('.').at(-1).toLowerCase()!==path.split('.').at(-1).toLowerCase())throw Error('請保留原副檔名。')
    const to=join(select.value,name)
    if(to===path){$('panel').close();return}
    if(check.checked){
      try{await scan(box)}catch(e){
        if($('panel').open){editPath(path,select.value);$('panelBody').querySelector('input').value=name}
        throw e
      }
    }
    const n=work.move(path,to)
    $('panel').close()
    sync();reopen(inside(active,path)?to+active.slice(path.length):active)
    toast('已暫存移動，更新 '+n+' 篇筆記的連結')
  })
}
function linksPanel(){
  const note=db.exact.get(active)
  if(note?.kind!=='note')return
  if(updating||working)return
  const box=modal('雙向連結'),left=unindexed().length
  const {targets,missing}=work.refs(note)
  const backlinks=work.notes.filter(f=>f!==note&&f.text!==undefined&&work.refs(f).targets.has(active))
  if(left){
    box.append(hint('目前已檢查 '+(work.notes.length-left)+' / '+work.notes.length+' 篇。掃描其餘筆記可補齊反向連結。'))
    box.append(action('掃描其餘 '+left+' 篇',async()=>{
      try{await scan(box);linksPanel()}catch(e){if($('panel').open){linksPanel();block(e.message)}}
    }))
  }
  function group(name,paths){
    box.append(el('h3','',name+' · '+paths.length))
    for(const path of paths)box.append(button(path,()=>{$('panel').close();go(path)},'note','option'))
  }
  group('連到此筆記',backlinks.map(f=>f.path));group('此筆記連到',[...targets])
  if(missing.size)box.append(hint('未解析的連結　'+[...missing].join('、')))
}
$('refs').onclick=linksPanel
function renderDifference(box,f){
  if(f.kind!=='note'){
    box.append(hint(f.kind==='dir'?'資料夾 · 使用 .gitkeep 保留空目錄。':kb(f.size)+' · '+(f.blob?'新附件':f.kind==='image'?'圖片':'附件')))
    if(f.blob){
      const img=el('img','thumb'),url=URL.createObjectURL(f.blob);urls.add(url)
      img.onload=img.onerror=()=>{URL.revokeObjectURL(url);urls.delete(url)}
      img.src=url;img.alt=basename(f.path);box.append(img)
    }
    return
  }
  if(f.deleted&&f.original===undefined){
    box.append(action('讀取原文',async()=>{
      const signal=controller.signal
      try{await getFile(f,signal);if(!signal.aborted){box.replaceChildren();renderDifference(box,f)}}
      catch(e){box.append(hint(e.message))}
    }))
    return
  }
  if(!f.deleted&&f.original===f.text)return box.append(hint('內文沒有變更'))
  const before=f.original??'',after=f.deleted?'':(f.text??'')
  if(before===after)return box.append(hint(f.deleted?'刪除空白筆記':'新增空白筆記'))
  const lines=diff(before,after)
  let added=0,removed=0
  for(const line of lines){
    if(line.type==='+')added++
    if(line.type==='-')removed++
  }
  if(!added&&!removed)return box.append(hint('只有換行格式變更。'))
  const counts=el('div','lineCounts')
  if(removed)counts.append(el('span','', '− 移除 '+removed+' 行'))
  if(added)counts.append(el('span','', '+ 新增 '+added+' 行'))
  box.append(counts)
  const pre=el('div','patch')
  pre.tabIndex=0;pre.setAttribute('role','region');pre.setAttribute('aria-label','修改前後差異')
  // Keep context around each edit. Batch rows so long notes stay responsive.
  let visible=[],context=[]
  function flush(){
    if(context.length>6)visible.push(...context.slice(0,2),{type:'…',text:'略過 '+(context.length-4)+' 行相同內容'},...context.slice(-2))
    else visible.push(...context)
    context=[]
  }
  for(const line of lines){
    if(line.type===' '){context.push(line);continue}
    flush();visible.push(line)
  }
  flush()
  let shown=0
  const more=action('顯示更多差異',appendRows,'soft')
  function appendRows(){
    const end=Math.min(visible.length,shown+300)
    const fragment=document.createDocumentFragment()
    for(;shown<end;shown++){
      const {type,text}=visible[shown]
      const row=el('div',type==='+'?'plus':type==='-'?'minus':type==='…'?'gap':'same')
      row.append(el('span','sign',type==='-'?'−':type),el('span','lineText',text||' '))
      fragment.append(row)
    }
    pre.append(fragment)
    more.hidden=shown>=visible.length
  }
  appendRows()
  box.append(pre,more)
}
function discardItem(f){
  const box=modal(f?'捨棄此變更？':'捨棄所有變更？')
  box.append(hint(f?'「'+f.path+'」會回復到讀取時的版本。相關圖片及其他變更仍可在清單中個別處理。':'這個分頁裡的修改與新增圖片都會清除，GitHub 上的檔案不會改變。'))
  addActions(box,action('取消',changesPanel),action('確定捨棄',async()=>{
    const keep=f?.path===active?f.base?.path:db?.exact.get(active)?.base?.path
    try{if(f)work.discard(f);else work.reset()}catch(e){block(e.message);return}
    sync();$('panel').close()
    if(blocking||pendingHead||checkAfter){await refresh();return}
    reopen(f&&f.path!==active&&db.exact.has(active)?active:keep||active)
    if(!work.dirty.length)message=''
  },'danger'))
}
function changesPanel(){
  if(!work||working||updating)return
  const dirty=work.dirty,canSubmit=writable()
  const box=modal('變更 · '+dirty.length)
  const review=el('div','review'),where=el('div','reviewTarget')
  box.append(review)
  where.append(icon(sample?'book':'branch'),el('span','targetName',sample?'離線範例':target()),
    el('span','modeLabel',sample?'分頁暫存':canSubmit?'讀寫':'唯讀'))
  review.append(where)
  if(!dirty.length){review.append(hint('目前沒有未提交的變更。'));return}
  if(blocking)review.append(action('處理遠端衝突',conflictPanel))
  const chosen=dirty.find(f=>f.path===active)||dirty.find(f=>f.kind==='note'&&!f.deleted)||dirty[0]
  const list=el('div','reviewFiles')
  review.append(list)
  for(const f of [chosen,...dirty.filter(x=>x!==chosen)]){
    const d=el('details','change'),head=el('summary'),op=change(f),file=el('span','reviewFile')
    file.append(el('b','',basename(f.path)))
    const moved=f.base&&f.base.path!==f.path
    if(moved)file.append(el('small','','原位置　'+f.base.path),el('small','','新位置　'+f.path))
    else if(dirname(f.path))file.append(el('small','',dirname(f.path)))
    head.append(el('span','pill'+(op==='刪除'?' deleted':''),op),file)
    const details=el('div','difference')
    d.append(head,details)
    const expand=()=>{
      if(!d.open||details.childElementCount||!d.isConnected)return
      const body=el('div','diffBody')
      details.append(body);renderDifference(body,f)
      const items=[action('捨棄此變更',()=>discardItem(f),'remove')]
      if(!f.deleted&&f.path!==active)items.unshift(action('開啟',()=>{$('panel').close();go(f.path)}))
      addActions(details,...items)
    }
    d.ontoggle=expand
    list.append(d)
    if(f===chosen){d.open=true;expand()}
  }
  const bottom=el('div','reviewBottom')
  review.append(bottom)
  const items=[]
  if(dirty.length>1)items.push(action('捨棄全部',()=>discardItem(null),'remove'))
  items.push(action('繼續編輯',()=>$('panel').close()))
  if(canSubmit){
    const msg=el('input','control');msg.placeholder='簡述這次的修改';msg.value=message;msg.maxLength=240
    msg.id='commitMessage';msg.oninput=()=>message=msg.value
    const label=el('label','captionLabel','提交訊息');label.htmlFor=msg.id
    bottom.append(label,msg)
    const push=action('提交並推送',confirmPush,'primary')
    push.disabled=blocking||!!pendingHead
    if(pendingHead)bottom.append(action('確認上次提交結果',()=>{$('panel').close();refresh()}))
    items.push(push)
  }else if(sample){
    bottom.append(hint('離線範例只保留在這個分頁。'))
  }else{
    bottom.append(hint('目前僅有讀取權限，草稿保留在此分頁。恢復 GitHub 權限後請重新整理。'))
  }
  addActions(bottom,...items)
}
function conflictPanel(){
  const box=modal('遠端與草稿有衝突')
  box.append(hint('為避免覆蓋他人的修改，已停止提交。可以把筆記草稿另存一份，或捨棄本機變更，再重新整理。'))
  for(const f of conflicts){
    box.append(el('h3','',f.path))
    if(f.kind==='note'&&!f.deleted&&f.text!==undefined)box.append(action('保留為另一篇筆記',async()=>{
      const name=f.path.replace(/\.md$/i,'')+'（衝突副本 '+new Date().toISOString().replace(/\D/g,'').slice(0,17)+'）.md'
      try{
        const copy=work.create(name,'note');work.update(copy,f.text);work.discard(f)
        sync();$('panel').close();active=name;await refresh()
      }catch(e){block(e.message)}
    }))
    box.append(action('捨棄這項變更',()=>discardItem(f),'remove'))
  }
  addActions(box,action('查看全部變更',changesPanel),action('稍後處理',()=>$('panel').close()))
}
function confirmPush(){
  if(!writable()||working||blocking||pendingHead||!work.dirty.length)return
  if(!message.trim())return block('請填寫提交訊息。')
  if(work.dirty.length>60)return block('單次最多 60 項變更。')
  const box=modal('確認提交至 GitHub')
  box.append(el('h3','',target()),hint(message),hint('共 '+work.dirty.length+' 項，包含 '+work.dirty.filter(f=>f.deleted).length+' 項刪除。將建立一次 Git 提交並更新 '+current.branch+'。'))
  if(identity.visibility!=='private')box.append(hint('請留意此儲存庫的可見範圍。'))
  for(const f of work.dirty)box.append(el('div','confirmRow',change(f)+'　'+f.path))
  addActions(box,action('返回',changesPanel),action('確認提交並推送',push,'primary'))
}
function unlock(){
  working=false;$('dismiss').disabled=false;status()
}
async function packChange(f){
  const path=p=>f.kind==='dir'?join(p,'.gitkeep'):p
  const c={from:f.base?path(f.base.path):null,sha:f.base?.sha||null,to:f.deleted?null:path(f.path)}
  if(!f.deleted){
    if(f.kind==='note'&&(!f.base||f.original!==f.text))c.text=f.text
    if(f.kind==='dir'&&!f.base)c.text=''
    if(f.blob){
      const bytes=new Uint8Array(await f.blob.arrayBuffer())
      let data=''
      for(let i=0;i<bytes.length;i+=16384)data+=String.fromCharCode(...bytes.subarray(i,i+16384))
      c.image=btoa(data)
    }
  }
  return c
}
async function push(){
  if(!writable()||working||blocking||pendingHead||!work.dirty.length||!message.trim()||!$('panel').open)return
  const box=modal('提交至 GitHub'),signal=controller.signal
  working=true;status();$('dismiss').disabled=true
  box.append(hint('正在檢查遠端版本並提交，請保持分頁開啟。'))
  try{
    if(work.dirty.reduce((sum,f)=>sum+(f.blob?.size||0),0)>7400000)throw problem('too_large')
    const changes=await Promise.all(work.dirty.map(packChange))
    const data={base:sha,message,changes,confirm:current.repo+'@'+current.branch}
    if(new TextEncoder().encode(JSON.stringify(data)).length>9900000)throw problem('too_large')
    submitted=snapshot();pendingHead=sha
    const result=await api('commit',data,signal)
    if(signal.aborted)return
    checkAfter=result.sha
    unlock()
    $('panel').close();await refresh()
    if(checkAfter)toast('已推送，請重新整理確認版本。')
  }catch(e){
    if(signal.aborted)return
    unlock();checkAfter=e.candidate||''
    box.replaceChildren(hint('草稿已保留。請先檢查遠端分支，再決定是否重新提交。'))
    if(pendingHead&&e.code!=='reauthentication_required'){
      try{
        const latest=await api('tree',{},signal)
        if(signal.aborted)return
        if(latest.sha===checkAfter||latest.sha!==sha){$('panel').close();await refresh();return}
        if(latest.sha===sha)pendingHead=''
      }catch{}
    }
    const error=el('div','error')
    box.append(error)
    showError(error,e,()=>{$('panel').close();refresh()})
    addActions(box,action('查看變更',changesPanel))
  }
}
$('panel').addEventListener('cancel',e=>{if(working)e.preventDefault()})
$('panel').addEventListener('click',e=>{if(working&&e.target===$('panel'))e.stopImmediatePropagation()},true)
$('panel').addEventListener('close',()=>scanController?.abort())
$('changes').onclick=$('fastChanges').onclick=changesPanel
