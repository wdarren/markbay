'use strict'
const {Drafts,change,join,inside,diff}=FolioModel
let work,editing=false,working=false,sample=false,blocking=false,dragging='',message='',checkAfter='',pendingHead='',conflicts=[]
let frame,submitted=[]
const snapshot=()=>work.dirty.map(f=>[f,f.path,f.text,f.deleted,f.blob])
const unchanged=(rows=submitted)=>rows.length===work.dirty.length&&snapshot().every((a,i)=>a.every((v,j)=>rows[i]?.[j]===v))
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
  indexSession?.sync();indexLabel()
  $('noteCount').textContent=work.notes.length
  layoutTree();status()
}
function status(){
  const count=work?.dirty.length||0
  $('dirtyN').textContent=String(count)
  $('changes').classList.toggle('pending',count>0)
  $('fastChanges').hidden=!count
  $('fastChanges').textContent=mbText.count(count,' 個變更')
  $('addNote').disabled=$('addFolder').disabled=!canEdit()||!work||working
  renderSelection();indexLabel()
  Attachments.status()
  if(!work||working||updating)return
  $('status').textContent=blocking?mbText('需處理衝突'):count?mbText('暫存於此分頁'):sample?mbText('離線範例'):mbText('已讀取 · ')+lastSync
}
function resetWorking(){
  stopIndex();work=null;working=sample=blocking=false
  submitted=[];conflicts=[];message=checkAfter=pendingHead='';dragging=''
  $('dismiss').disabled=false
  status()
}
function receiveTree(data){
  if(sample&&hasDrafts()){toast(mbText('請先捨棄範例變更。'));return false}
  if(work&&hasDrafts()){
    if(checkAfter&&checkAfter===data.sha&&unchanged()){
      toast(mbText('已確認提交成功 · ')+data.sha.slice(0,7));work=null;message=''
    }else{
      conflicts=work.reconcile(data.files)
      if(conflicts.length){
        blocking=true;$('status').textContent=mbText('遠端有更新')
        $('notice').hidden=false
        $('notice').replaceChildren(el('span','',mbText('遠端已修改 {0} 個相同檔案。草稿仍保留。',conflicts.length)),action(mbText('處理衝突'),conflictPanel))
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
  if(working)return block(mbText('作業進行中，請稍候。'))
  const leave=async()=>{
    closeSession(mbText('已結束工作階段'))
    if(!exit)return
    try{
      const res=await fetch('/auth/logout',{method:'POST',credentials:'same-origin',redirect:'error'})
      if(!res.ok)throw Error()
      location.replace('/')
    }catch{toast(mbText('無法確認登出，請重新連線後再登出。'))}
  }
  if(!hasDrafts())return leave()
  const box=modal(mbText('離開前確認'))
  box.append(hint(mbText('還有 {0} 個變更只存在本分頁，離開後就會清除。',work.dirty.length)))
  addActions(box,action(mbText('繼續編輯'),()=>$('panel').close()),action(mbText('檢視變更'),changesPanel),action(mbText('清除並離開'),leave,'danger'))
}
function setupHelp(box,e){
  box.append(action(mbText('選擇儲存庫'),openPicker,'primary'))
  box.append(action(mbText('先試編離線範例'),startSample))
}
const englishSample=()=>[
  [
    "Travel/Forest photography.md",
    "---\ntags: [photography, hiking]\n---\n# Forest photography\n\nAt five in the morning, mist still filled the valley.\n\n## Light and composition\n\nSee [[Packing list]].\n\n| Time | Subject |\n| --- | --- |\n| Dawn | Cloud inversion |\n"
  ],
  [
    "Travel/Packing list.md",
    "# Packing list\n\n- Camera\n- Tripod\n\n[Photo notes](Forest%20photography.md)\n"
  ],
  [
    "Reading/Ideas.md",
    "# Ideas\n\n[[Forest photography#Light and composition|Framing practice]]\n"
  ]
]
const chineseSample=()=>[
  [
    "旅行/山林攝影筆記.md",
    "---\ntags: [攝影, 山林]\n---\n# 山林攝影筆記\n\n清晨五點，山谷還浸在薄霧裡。\n\n## 光線與構圖\n\n延伸閱讀：[[行前清單]]\n\n| 時間 | 主題 |\n| --- | --- |\n| 清晨 | 雲海 |\n"
  ],
  [
    "旅行/行前清單.md",
    "# 行前清單\n\n- 相機\n- 腳架\n\n[攝影筆記](山林攝影筆記.md)\n"
  ],
  [
    "閱讀/靈感.md",
    "# 靈感\n\n[[山林攝影筆記#光線與構圖|取景練習]]\n"
  ]
]
function startSample(){
  if(hasDrafts())return
  const demo=mbText.isEnglish()?englishSample():chineseSample()
  ticket=identity=null;current.mode='read';sample=true;sha='';lastSync=''
  work=new Drafts(demo.map(([path,text])=>({path,size:new TextEncoder().encode(text).length,kind:'note'})))
  for(const [i,f] of work.entries.entries())f.text=f.original=demo[i][1]
  $('footLink').lastChild.textContent=mbText('範例')
  $('notice').hidden=false
  $('notice').replaceChildren(el('span','',mbText('離線範例 · 無法提交至 GitHub')),action(mbText('重新連線'),refresh))
  startIndex({});sync();go(demo[0][0],'',false)
}
function dropEditor(){
  window.FolioBridge=null
  editing=false
  $('editorSlot').replaceChildren();$('editorSlot').hidden=true
  $('scroll').hidden=false
  $('edit').textContent=mbText('編輯');$('edit').title=mbText('編輯筆記')
  $('refs').hidden=$('edit').hidden=true
  frame=null
}
function mountEditor(f,raw=false){
  if(!canEdit())return
  disposePage()
  editing=true
  $('scroll').hidden=true;$('editorSlot').hidden=false
  $('refs').hidden=$('edit').hidden=false
  $('edit').textContent=mbText('閱讀');$('edit').title=mbText('切換到閱讀模式')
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
    locale:mbText.locale,
    active:()=>!signal.aborted&&!working&&editing,
    sourceLink:(url,force)=>window.Sources?.link(url,force),
    changedSource:()=>window.Sources?.schedule(),
    makeLink:(path,label)=>Knowledge.link(db,f.path,path,wikiDefault,label),
    current:f.path,md:f.text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n'),raw,
    notes:()=>work.notes.map(n=>({name:title(n),p:dirname(n.path),id:n.path,html:'',images:[]})),
    prepareImage:blob=>Attachments.prepare(blob),
    attachmentError:extra=>Attachments.check(extra),
    imageTaken:name=>work.taken(join(assetDir,name)),
    names:files.filter(x=>dirname(x.path)===assetDir).map(x=>basename(x.path)),
    touch:resetIdle,
    newNote:()=>addItem('note',dir),
    changes:changesPanel,
    update(md){
      if(signal.aborted||working)return
      const was=change(f)
      const imagesChanged=work.update(f,md)
      noteChanged(f)
      if(imagesChanged||was!==change(f))layoutTree()
      $('info').textContent=md.replace(/\s/g,'').length.toLocaleString()+mbText(' 字元')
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
      const error=Attachments.check([blob])
      if(error)throw Error(error)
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
    jump(raw,wiki){const hit=resolve(db,f.path,raw,wiki);if(hit)followTarget(hit);else toast(mbText('找不到連結目標'))}
  }
  frame=el('iframe');frame.title=mbText('圖文與 Markdown 編輯器');frame.src='/edit/index.html'
  $('editorSlot').append(frame)
  window.Sources?.note(f)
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
  more.title=mbText('管理 ')+basename(f.path);more.setAttribute('aria-label',more.title)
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
    box.append(button(mbText('新增筆記'),()=>addItem('note',path),'note','option'))
    box.append(button(mbText('新增子資料夾'),()=>addItem('dir',path),'newFolder','option'))
  }
  box.append(button(mbText('重新命名或移動'),()=>editPath(path),'dir','option'))
  box.append(button(dir?mbText('刪除資料夾'):mbText('刪除檔案'),()=>deletePath(path),'close','option remove'))
}
function pathFields(box,parent,initial,exclude){
  const input=el('input','control');input.value=initial;input.placeholder=mbText('名稱');input.autocomplete='off'
  input.setAttribute('aria-label',mbText('名稱'))
  const select=el('select','control');select.setAttribute('aria-label',mbText('所在資料夾'))
  for(const dir of [...db.dirs.keys()].sort()){
    if(exclude&&inside(dir,exclude))continue
    select.add(new Option(dir||mbText('我的知識庫（根目錄）'),dir))
  }
  select.value=parent
  box.append(el('label','captionLabel',mbText('名稱')),input,el('label','captionLabel',mbText('所在資料夾')),select)
  input.focus();input.select()
  return [input,select]
}
function applyBox(box,label,input,fn){
  const apply=action(label,async()=>{
    if(working)return
    try{apply.disabled=true;await fn()}catch(e){block(e.message)}finally{apply.disabled=false}
  },'primary')
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();apply.click()}}
  addActions(box,action(mbText('取消'),()=>$('panel').close()),apply)
}
function addItem(kind,parent=folder()){
  if(!canEdit())return
  if(!work||working||updating)return
  const box=modal(kind==='note'?mbText('新增筆記'):mbText('新增資料夾'))
  const [input,select]=pathFields(box,parent,'')
  applyBox(box,mbText('建立'),input,async()=>{
    let name=input.value.trim()
    if(!name||name.includes('/'))throw Error(mbText('請輸入有效名稱。'))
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
  const box=modal(mbText('刪除前確認'))
  const n=files.filter(f=>inside(f.path,path)).length
  box.append(hint(mbText('「{0}」共 {1} 個項目將列入刪除。其他筆記中的連結可能失效。',path,n)))
  addActions(box,action(mbText('取消'),()=>$('panel').close()),action(mbText('列入刪除'),()=>{
    work.remove(path);$('panel').close();sync()
    reopen(inside(active,path)?dirname(path):active)
  },'danger'))
}
function reopen(target=active){
  stack=stack.filter(x=>db.dirs.has(x.path)||db.exact.has(x.path))
  const p=db.dirs.has(target)||db.exact.has(target)?target:''
  go(p,'',false)
}
$('refs').onclick=()=>linksPanel()
function renderDifference(box,f){
  if(f.kind!=='note'){
    box.append(hint(f.kind==='dir'?mbText('資料夾 · 使用 .gitkeep 保留空目錄。'):kb(f.size)+' · '+(f.blob?mbText('新附件'):f.kind==='image'?mbText('圖片'):mbText('附件'))))
    if(f.blob&&f.kind==='image'){
      const img=el('img','thumb'),url=URL.createObjectURL(f.blob);urls.add(url)
      img.onload=img.onerror=()=>{URL.revokeObjectURL(url);urls.delete(url)}
      img.src=url;img.alt=basename(f.path);box.append(img)
    }
    return
  }
  if(f.deleted&&f.original===undefined){
    box.append(action(mbText('讀取原文'),async()=>{
      const signal=controller.signal
      try{await getFile(f,signal);if(!signal.aborted){box.replaceChildren();renderDifference(box,f)}}
      catch(e){box.append(hint(e.message))}
    }))
    return
  }
  if(!f.deleted&&f.original===f.text)return box.append(hint(mbText('內文沒有變更')))
  const before=f.original??'',after=f.deleted?'':(f.text??'')
  if(before===after)return box.append(hint(f.deleted?mbText('刪除空白筆記'):mbText('新增空白筆記')))
  const lines=diff(before,after)
  let added=0,removed=0
  for(const line of lines){
    if(line.type==='+')added++
    if(line.type==='-')removed++
  }
  if(!added&&!removed)return box.append(hint(mbText('只有換行格式變更。')))
  const counts=el('div','lineCounts')
  if(removed)counts.append(el('span','', mbText('− 移除 ')+mbText.count(removed,' 行')))
  if(added)counts.append(el('span','', mbText('+ 新增 ')+mbText.count(added,' 行')))
  box.append(counts)
  const pre=el('div','patch')
  pre.tabIndex=0;pre.setAttribute('role','region');pre.setAttribute('aria-label',mbText('修改前後差異'))
  // Keep context around each edit. Batch rows so long notes stay responsive.
  let visible=[],context=[]
  function flush(){
    if(context.length>6)visible.push(...context.slice(0,2),{type:'…',text:mbText('略過 {0} 行相同內容',context.length-4)},...context.slice(-2))
    else visible.push(...context)
    context=[]
  }
  for(const line of lines){
    if(line.type===' '){context.push(line);continue}
    flush();visible.push(line)
  }
  flush()
  let shown=0
  const more=action(mbText('顯示更多差異'),appendRows,'soft')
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
  const box=modal(f?mbText('捨棄此變更？'):mbText('捨棄所有變更？'))
  box.append(hint(f?mbText('「{0}」會回復到讀取時的版本。相關圖片及其他變更仍可在清單中個別處理。',f.path):mbText('這個分頁裡的修改與新增圖片都會清除，GitHub 上的檔案不會改變。')))
  addActions(box,action(mbText('取消'),changesPanel),action(mbText('確定捨棄'),async()=>{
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
  if(work.checkImages()){layoutTree();status()}
  const dirty=work.dirty,canSubmit=writable()
  const box=modal(mbText('變更 · ')+dirty.length)
  const review=el('div','review'),where=el('div','reviewTarget')
  box.append(review)
  where.append(icon(sample?'book':'branch'),el('span','targetName',sample?mbText('離線範例'):target()),
    el('span','modeLabel',sample?mbText('分頁暫存'):canSubmit?mbText('讀寫'):mbText('唯讀')))
  review.append(where)
  Attachments.summary(review)
  if(!dirty.length){review.append(hint(mbText('目前沒有未提交的變更。')));return}
  if(blocking)review.append(action(mbText('處理遠端衝突'),conflictPanel))
  if(work.lastMove&&!pendingHead&&!blocking)review.append(action(mbText('復原上次搬移與連結更新'),()=>{
    const currentFile=db.exact.get(active)
    work.undoMove();sync();$('panel').close();reopen(currentFile?.path||active)
  }))
  const chosen=dirty.find(f=>f.path===active)||dirty.find(f=>f.kind==='note'&&!f.deleted)||dirty[0]
  const list=el('div','reviewFiles')
  review.append(list)
  for(const f of [chosen,...dirty.filter(x=>x!==chosen)]){
    const d=el('details','change'),head=el('summary'),op=change(f),file=el('span','reviewFile')
    file.append(el('b','',basename(f.path)))
    const moved=f.base&&f.base.path!==f.path
    if(moved)file.append(el('small','',mbText('原位置　')+f.base.path),el('small','',mbText('新位置　')+f.path))
    else if(dirname(f.path))file.append(el('small','',dirname(f.path)))
    head.append(el('span','pill'+(op==='刪除'?' deleted':''),mbText(op==='刪除'?'已刪除':op)),file)
    const details=el('div','difference')
    d.append(head,details)
    const expand=()=>{
      if(!d.open||details.childElementCount||!d.isConnected)return
      const body=el('div','diffBody')
      details.append(body);renderDifference(body,f)
      const items=[action(mbText('捨棄此變更'),()=>discardItem(f),'remove')]
      if(!f.deleted&&f.path!==active)items.unshift(action(mbText('開啟'),()=>{$('panel').close();go(f.path)}))
      addActions(details,...items)
    }
    d.ontoggle=expand
    list.append(d)
    if(f===chosen){d.open=true;expand()}
  }
  const bottom=el('div','reviewBottom')
  review.append(bottom)
  const items=[]
  if(dirty.length>1)items.push(action(mbText('捨棄全部'),()=>discardItem(null),'remove'))
  items.push(action(mbText('繼續編輯'),()=>$('panel').close()))
  if(canSubmit){
    const msg=el('input','control');msg.placeholder=mbText('簡述這次的修改');msg.value=message;msg.maxLength=240
    msg.id='commitMessage';msg.oninput=()=>message=msg.value
    const label=el('label','captionLabel',mbText('提交訊息'));label.htmlFor=msg.id
    bottom.append(label,msg)
    const push=action(mbText('提交並推送'),confirmPush,'primary')
    push.disabled=blocking||!!pendingHead
    if(pendingHead)bottom.append(action(mbText('確認上次提交結果'),()=>{$('panel').close();refresh()}))
    items.push(push)
  }else if(sample){
    bottom.append(hint(mbText('離線範例只保留在這個分頁。')))
  }else{
    bottom.append(hint(mbText('目前僅有讀取權限，草稿保留在此分頁。恢復 GitHub 權限後請重新整理。')))
  }
  addActions(bottom,...items)
}
function conflictPanel(){
  const box=modal(mbText('遠端與草稿有衝突'))
  box.append(hint(mbText('為避免覆蓋他人的修改，已停止提交。可以把筆記草稿另存一份，或捨棄本機變更，再重新整理。')))
  for(const f of conflicts){
    box.append(el('h3','',f.path))
    if(f.kind==='note'&&!f.deleted&&f.text!==undefined)box.append(action(mbText('保留為另一篇筆記'),async()=>{
      const name=f.path.replace(/\.md$/i,'')+mbText('（衝突副本 {0}）.md',new Date().toISOString().replace(/\D/g,'').slice(0,17))
      try{
        const copy=work.create(name,'note');work.update(copy,f.text);work.discard(f)
        sync();$('panel').close();active=name;await refresh()
      }catch(e){block(e.message)}
    }))
    box.append(action(mbText('捨棄這項變更'),()=>discardItem(f),'remove'))
  }
  addActions(box,action(mbText('查看全部變更'),changesPanel),action(mbText('稍後處理'),()=>$('panel').close()))
}
function confirmPush(only=false){
  only=only===true
  if(!writable()||working||blocking||pendingHead||(only?work.dirty.length:!work.dirty.length))return
  if(!message.trim())return block(mbText('請填寫提交訊息。'))
  if(work.checkImages()){status();changesPanel();return}
  const over=Attachments.check([])
  if(over)return block(over)
  if(work.dirty.length>500)return block(mbText('單次最多 500 項變更。'))
  const box=modal(mbText('確認提交至 GitHub'))
  box.append(el('h3','',target()),hint(message),hint(only?mbText('只提交連結與全文索引。'):mbText('共 {0} 項，包含 {1} 項刪除。將建立一次 Git 提交並更新 {2}。',work.dirty.length,work.dirty.filter(f=>f.deleted).length,current.branch)))
  if(identity.visibility!=='private')box.append(hint(mbText('請留意此儲存庫的可見範圍。')))
  for(const f of work.dirty)box.append(el('div','confirmRow',mbText(change(f))+'　'+f.path))
  Attachments.summary(box,true)
  const reviewed=snapshot()
  const include=choiceBox(box,mbText('一併儲存索引與全文詞彙至 .markbay/（同一筆提交）'),true)
  include.disabled=only
  box.append(hint(mbText('索引包含檔名、連結、標籤、屬性與搜尋詞彙。能讀取此分支的人也能讀取索引。')))
  addActions(box,action(mbText('返回'),only?indexPanel:changesPanel),action(mbText('確認提交並推送'),()=>push(only,include.checked,reviewed),'primary'))
}
function unlock(){
  working=false;$('dismiss').disabled=false;status()
}
function packChange(f){
  const path=p=>f.kind==='dir'?join(p,'.gitkeep'):p
  const c={from:f.base?path(f.base.path):null,sha:f.base?.sha||null,to:f.deleted?null:path(f.path)}
  if(!f.deleted){
    if(f.kind==='note'&&(!f.base||f.original!==f.text))c.text=f.text
    if(f.kind==='dir'&&!f.base)c.text=''
    if(f.blob)c.receipt={sha:'0'.repeat(40),size:f.blob.size,proof:'0'.repeat(43)}
  }
  return c
}
// Limit peak memory to a single batch. Never send attachment bytes during
// preview, conversion, editing or review. Receipts stay local to one push.
async function uploadBatches(rows,data,signal,progress){
  const files=rows.flatMap(([f],i)=>f.blob?[{blob:f.blob,change:data.changes[i]}]:[])
  const start=Date.now()
  for(let offset=0;offset<files.length;){
    // Each attachment is one GitHub write. Pace long runs at the browser,
    // outside the Worker and without retrying any write automatically.
    if(files.length>64&&offset){
      const wait=start+offset*1000-Date.now()
      if(wait>0)await new Promise(resolve=>setTimeout(resolve,wait))
      signal.throwIfAborted()
    }
    const batch=[]
    let bytes=0
    while(batch.length<8&&offset<files.length){
      const next=files[offset]
      if(bytes+next.blob.size>10_000_000)break
      batch.push(next);bytes+=next.blob.size;offset++
    }
    if(!batch.length)throw problem('too_large')
    progress.textContent=mbText('正在傳送附件 {0} / {1}，完成後會建立一筆提交。',offset,files.length)
    const items=[]
    for(const {blob,change} of batch){
      const content=await new Promise((resolve,reject)=>{
        const r=new FileReader()
        r.onload=()=>resolve(r.result.slice(r.result.indexOf(',')+1))
        r.onerror=()=>reject(r.error)
        r.readAsDataURL(blob)
      })
      items.push({to:change.to,content})
    }
    signal.throwIfAborted()
    if(!unchanged(rows))throw problem('revision_changed')
    const result=await api('attachments',{base:data.base,confirm:data.confirm,items},signal)
    if(result.receipts?.length!==batch.length)throw problem('tool_error')
    for(const [i,item] of batch.entries()){
      const receipt=result.receipts[i]
      if(!receipt?.sha||!receipt.proof||receipt.size!==item.blob.size)throw problem('tool_error')
      item.change.receipt=receipt
    }
  }
}
async function push(only,include,reviewed){
  if(!writable()||working||blocking||pendingHead||(only?work.dirty.length:!work.dirty.length)||!message.trim()||!$('panel').open)return
  const box=modal(mbText('提交至 GitHub')),signal=controller.signal
  working=true;status();$('dismiss').disabled=true
  const progress=hint(mbText('正在檢查遠端版本並提交，請保持分頁開啟。'))
  box.append(progress)
  try{
    const over=Attachments.check([])
    if(over)throw Error(over)
    const changes=reviewed.map(([f])=>packChange(f))
    if(include)changes.push(...await indexSession.pack())
    if(signal.aborted)return
    const verify=()=>{
      work.checkImages()
      if(!unchanged(reviewed))throw Error(mbText('變更清單已更新，請重新確認。'))
    }
    verify()
    const data={base:sha,message,changes,confirm:current.repo+'@'+current.branch}
    if(new TextEncoder().encode(JSON.stringify(data)).length>19900000)throw Error(mbText('文字、索引和附件清單合計超出 19.9 MB。請取消勾選索引或減少變更。'))
    await uploadBatches(reviewed,data,signal,progress)
    if(signal.aborted)return
    verify()
    progress.textContent=mbText('正在檢查遠端版本並提交，請保持分頁開啟。')
    submitted=reviewed;pendingHead=sha
    const result=await api('commit',data,signal)
    if(signal.aborted)return
    checkAfter=result.sha
    unlock()
    $('panel').close();await refresh()
    if(only&&sha===result.sha){checkAfter='';message='';toast(mbText('索引已提交'))}
    if(checkAfter)toast(mbText('已推送，請重新整理確認版本。'))
  }catch(e){
    if(signal.aborted)return
    unlock();checkAfter=e.candidate||''
    box.replaceChildren(hint(mbText('草稿已保留。請先檢查遠端分支，再決定是否重新提交。')))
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
    if(!e.code)error.textContent=e.message
    else showError(error,e,()=>{$('panel').close();refresh()})
    addActions(box,action(mbText('查看變更'),changesPanel))
  }
}
$('panel').addEventListener('cancel',e=>{if(working)e.preventDefault()})
$('panel').addEventListener('click',e=>{if(working&&e.target===$('panel'))e.stopImmediatePropagation()},true)
$('panel').addEventListener('close',()=>{panelJob?.abort();panelJob=null})
$('changes').onclick=$('fastChanges').onclick=changesPanel

// Keep the current editor and undo history intact. No session restart, tree
// fetch, or serialization of note bodies is needed to change the language.
function switchLanguage(choice){
  if(working||updating)return
  if(frame?.contentDocument?.querySelector('dialog[open]')){
    $('language').value=mbText.preference()
    return block(mbText('等待目前的對話框關閉後再切換語言。'))
  }
  mbText.set(choice,true)
  $('panel').close()
  status()
  if(!db){
    if(disconnected)closeSession()
    else refresh()
    return
  }
  layoutTree();crumb()
  if(sample)$('notice').replaceChildren(el('span','',mbText('離線範例 · 無法提交至 GitHub')),action(mbText('重新連線'),refresh))
  window.Sources?.translate()
  if(editing){
    $('edit').textContent=mbText('閱讀')
    $('edit').title=mbText('切換到閱讀模式')
    frame.title=mbText('圖文與 Markdown 編輯器')
    frame.contentWindow.relabelEditor?.()
    $('info').textContent=db.exact.get(active).text.replace(/\s/g,'').length.toLocaleString()+mbText(' 字元')
  }else{
    const top=$('scroll').scrollTop
    go(active,'',false,true).then(()=>{$('scroll').scrollTop=top})
  }
}
