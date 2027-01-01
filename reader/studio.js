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
  box.querySelector('.moveProgress')?.remove()
  box.append(el('p','failure',msg))
  box.lastChild.scrollIntoView({block:'nearest'})
}
function sync(){
  files=work.visible;db=work.db
  Workspace.sync()
  indexSession?.sync();indexLabel()
  $('noteCount').textContent=work.notes.length
  layoutTree();status()
}
function warnBeforeLeave(event){
  event.preventDefault()
  event.returnValue=true
}
function status(){
  const count=work?.dirty.length||0
  const pending=count>0||working||!!pendingHead
  if(pending)window.addEventListener('beforeunload',warnBeforeLeave)
  else window.removeEventListener('beforeunload',warnBeforeLeave)
  $('dirtyN').textContent=String(count)
  $('changes').classList.toggle('pending',count>0)
  $('fastChanges').hidden=!count
  $('fastChanges').textContent=mbText.count(count,' 個變更')
  $('addNote').disabled=$('addFolder').disabled=!canEdit()||!work||working
  batchStatus()
  renderSelection(pending);indexLabel()
  Attachments.status()
  Workspace.paint()
  if(!work||working||updating)return
  $('status').textContent=blocking?mbText('需處理衝突'):count?mbText('暫存於此分頁'):sample?mbText('離線範例'):mbText('已讀取 · ')+lastSync
}
function resetWorking(){
  Workspace.reset()
  AssetLibrary.clear()
  window.Sources?.reset()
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
async function leaveWorkspace(signOut){
  closeSession(mbText('已結束工作階段'))
  if(!signOut)return
  try{
    const res=await fetch('/auth/logout',{method:'POST',credentials:'same-origin',redirect:'error'})
    if(!res.ok)throw Error()
    location.replace('/')
  }catch{toast(mbText('無法確認登出，請重新連線後再登出。'))}
}
function changeSummary(dirty){
  const groups={note:0,image:0,dir:0,file:0}
  for(const f of dirty)groups[Object.hasOwn(groups,f.kind)?f.kind:'file']++
  const units={note:' 篇筆記',image:' 張圖片',dir:' 個資料夾',file:' 個其他附件'}
  return Object.keys(groups).filter(k=>groups[k]).map(k=>mbText.count(groups[k],units[k])).join(' · ')
}
function requestClose(signOut,discard=false){
  if(working||(updating&&hasDrafts()))return block(mbText('作業進行中，請稍候。'))
  if(work?.checkImages()){layoutTree();status()}
  if(!hasDrafts()&&!pendingHead)return leaveWorkspace(signOut)
  const rows=snapshot()
  const question=signOut?mbText('確定捨棄並登出？'):mbText('確定捨棄並離開？')
  const box=modal(discard?question:mbText('離開前確認'))
  const warning=el('div','leaveWarning')
  warning.setAttribute('role','alert')
  if(rows.length){
    warning.append(el('strong','',changeSummary(work.dirty)),hint(mbText('變更僅存於本分頁，捨棄後無法復原。')))
  }
  if(pendingHead)warning.append(hint(mbText('提交結果尚未確認。離開不會撤回已送出的請求。')))
  box.append(warning)
  const keep=action(mbText('繼續編輯'),()=>$('panel').close())
  const discardLabel=signOut?mbText('捨棄並登出'):mbText('捨棄並離開')
  const drop=action(discard?mbText('確定捨棄'):discardLabel,()=>{
    if(!discard)return requestClose(signOut,true)
    if(!unchanged(rows))return requestClose(signOut)
    leaveWorkspace(signOut)
  },discard?'danger':'remove')
  const items=discard?[keep,drop]:[drop,keep]
  if(!discard){
    if(pendingHead)items.push(checkLastCommit())
    else if(writable()&&!blocking){
      const afterCommit=signOut?'signOut':'end'
      items.push(action(signOut?mbText('提交並登出'):mbText('提交並離開'),()=>changesPanel({afterCommit}),'primary'))
    }else items.push(action(mbText('檢視變更'),changesPanel,'primary'))
  }
  addActions(box,...items)
  keep.focus()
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
    "Templates/Field notes.md",
    "---\ntags: [photography]\n---\n# Field notes\n\nCheck the ==light== before setting up.[^light]\n\n```mermaid\nflowchart LR\n  A[Scout] --> B[Set up] --> C[Shoot]\n```\n\nExposure time $t = 1/125$ s. See [[Packing list]].\n\n[^light]: Record the time and direction of the sunlight.\n"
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
    "模板/外拍紀錄.md",
    "---\ntags: [攝影]\n---\n# 外拍紀錄\n\n架設相機前，先確認==光線==。[^光線]\n\n```mermaid\nflowchart LR\n  A[勘景] --> B[架設相機] --> C[拍攝]\n```\n\n快門時間 $t = 1/125$ 秒。出發前請看 [[行前清單]]。\n\n[^光線]: 記錄時間與陽光方向。\n"
  ],
  [
    "閱讀/靈感.md",
    "# 靈感\n\n[[山林攝影筆記#光線與構圖|取景練習]]\n"
  ]
]
function startSample(){
  if(hasDrafts())return
  Workspace.reset()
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
function mountEditor(f,raw=false,anchor=''){
  if(!canEdit())return
  disposePage()
  editing=true
  $('scroll').hidden=true;$('editorSlot').hidden=false
  $('refs').hidden=$('edit').hidden=false
  $('edit').textContent=mbText('閱讀');$('edit').title=mbText('切換到閱讀模式')
  frame=editorFrame(f,raw,pageCtrl.signal,urls,false,anchor)
  window.FolioBridge=frame.markbayHost
  $('editorSlot').append(frame)
  window.Sources?.note(f)
  status()
}
// Each iframe owns its bridge and abort signal. Only the drafts are shared.
function editorFrame(f,raw,signal,urls,peer=false,anchor=''){
  const dir=dirname(f.path),assetDir=join(dir,'assets')
  const cache=new Map()
  const temp=blob=>{const src=URL.createObjectURL(blob);urls.add(src);return src}
  const queue=[],runningSet=new Set()
  function pump(){
    while(queue.length&&runningSet.size<2&&!signal.aborted){
      const run=queue.shift();runningSet.add(run)
      run().finally(()=>{runningSet.delete(run);pump()})
    }
  }
  const frame=el('iframe')
  const live=()=>!signal.aborted&&!working&&canEdit()&&db?.exact.get(f.path)===f
  frame.markbayHost={
    draw:Engines.draw,bindLinks:root=>LinkPreview.bind(root,f,signal),
    locale:mbText.locale,peer,anchor,readOnly:!canEdit(),
    position:Workspace.position(f),
    active:live,
    sourceLink:(url,force)=>!peer&&window.Sources?.link(url,force),
    changedSource:()=>window.Sources?.schedule(),
    makeLink:(path,label)=>Knowledge.link(db,f.path,path,wikiDefault,label),
    current:f.path,md:f.text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n'),raw,
    notes:()=>work.notes.map(n=>({name:title(n),p:dirname(n.path),id:n.path,html:'',images:[]})),
    prepareImage:blob=>Attachments.prepare(blob),
    attachmentError:extra=>Attachments.check(extra),
    imageTaken:name=>work.taken(join(assetDir,name)),
    names:files.filter(x=>dirname(x.path)===assetDir).map(x=>basename(x.path)),
    newNote:()=>addItem('note',dir),
    changes:changesPanel,
    update(md){
      if(!live())return
      const was=change(f)
      const imagesChanged=work.update(f,md)
      Workspace.edited(f)
      noteChanged(f)
      if(imagesChanged||was!==change(f))layoutTree()
      if(!peer)$('info').textContent=md.replace(/\s/g,'').length.toLocaleString()+mbText(' 字元')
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
      if(!live())return ''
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
    jump(raw,wiki,beside){const hit=resolve(db,f.path,raw,wiki);if(hit)followTarget(hit,beside);else toast(mbText('找不到連結目標'))}
  }
  frame.title=mbText('圖文與 Markdown 編輯器');frame.src='/edit/index.html'
  return frame
}
$('edit').onclick=()=>{
  if(working||!work||updating)return
  if(!editing)mountEditor(db.exact.get(active))
  else{Workspace.save();dropEditor();go(active,'',false)}
}
// Selection follows file objects across folder expansion and search redraws.
let pickedFiles=null,pickAnchor=null
function batchStatus(){
  if(pickedFiles)for(const f of pickedFiles){
    if(f.unused||db?.exact.get(f.path)!==f)pickedFiles.delete(f)
  }
  const disabled=!canEdit()||!work||working||blocking||!!pendingHead
  $('addRow').hidden=!!pickedFiles
  $('batchRow').hidden=!pickedFiles
  if(!pickedFiles)return
  $('batchCount').textContent=mbText('已選 {0} 個檔案',pickedFiles.size)
  $('batchMove').disabled=$('batchDelete').disabled=disabled||!pickedFiles.size
}
function endBatch(){
  pickedFiles=pickAnchor=null
  layoutTree()
  $('tree').querySelector('[aria-current],.treeItem,.result')?.focus({preventScroll:true})
}
// Both search and the tree expose only the files in the current display order.
function pickButton(b,f){
  const open=b.onclick
  b.pickFile=f
  if(!pickedFiles){
    let hold
    const cancel=()=>clearTimeout(hold)
    b.onpointerdown=e=>{
      if(e.pointerType!=='touch')return
      const {clientX:x,clientY:y}=e
      b.onpointermove=v=>{if(Math.hypot(v.clientX-x,v.clientY-y)>9)cancel()}
      hold=setTimeout(()=>{
        if(!b.isConnected||pickedFiles)return
        // Opening the batch toolbar shifts rows under the finger. Discard the
        // release click from this gesture, never the user's next pointerdown.
        const release=new AbortController(),opts={capture:true,once:true,signal:release.signal}
        window.addEventListener('pointerdown',()=>release.abort(),opts)
        window.addEventListener('keydown',()=>release.abort(),opts)
        window.addEventListener('click',click=>{
          release.abort()
          if(click.detail){click.preventDefault();click.stopImmediatePropagation()}
        },opts)
        beginBatch(f)
      },520)
    }
    b.onpointerup=b.onpointercancel=b.onpointerleave=cancel
    b.oncontextmenu=e=>{if(e.pointerType==='touch'){e.stopPropagation();e.preventDefault()}}
  }
  if(pickedFiles){
    b.classList.remove('selected')
    b.removeAttribute('aria-current')
    b.setAttribute('role','checkbox')
    b.setAttribute('aria-label',f.path)
    b.setAttribute('aria-checked',String(pickedFiles.has(f)))
  }
  b.onclick=e=>{
    const toggle=e.ctrlKey||e.metaKey
    if(!toggle&&!e.shiftKey&&!pickedFiles){
      pickAnchor=f
      return open(e)
    }
    e.preventDefault()
    if(working||updating||blocking||pendingHead||!canEdit())return
    const wasPicking=!!pickedFiles
    pickedFiles??=new Set()
    if(!wasPicking&&toggle&&!e.shiftKey&&pickAnchor&&pickAnchor!==f&&pickAnchor.path===active&&
       [...$('tree').querySelectorAll('.treeItem,.result')].some(n=>n.pickFile===pickAnchor))pickedFiles.add(pickAnchor)
    if(e.shiftKey){
      const order=Array.from($('tree').querySelectorAll('.treeItem,.result'),n=>n.pickFile).filter(Boolean)
      const a=order.indexOf(pickAnchor),z=order.indexOf(f)
      if(!toggle)pickedFiles.clear()
      if(a<0||z<0){pickAnchor=f;pickedFiles.add(f)}
      else for(const file of order.slice(Math.min(a,z),Math.max(a,z)+1))pickedFiles.add(file)
    }else{
      pickAnchor=f
      if(!pickedFiles.delete(f))pickedFiles.add(f)
    }
    if(!pickedFiles.size&&toggle)return endBatch()
    if(!wasPicking)return layoutTree()
    for(const n of $('tree').querySelectorAll('[role=checkbox]'))n.setAttribute('aria-checked',String(pickedFiles.has(n.pickFile)))
    batchStatus()
  }
}
function beginBatch(f){
  if(working||updating||blocking||pendingHead||!canEdit()||db?.exact.get(f.path)!==f)return
  pickedFiles=new Set([f]);pickAnchor=f
  facet='files'
  layoutTree()
  $('endBatch').focus()
}
$('endBatch').onclick=endBatch
function batchPaths(){
  batchStatus()
  if(!pickedFiles?.size||working||updating||$('batchMove').disabled)return
  return [...pickedFiles].map(f=>f.path)
}
$('batchMove').onclick=()=>{
  const paths=batchPaths()
  if(paths)editPath(paths,dirname(paths[0]))
}
$('batchDelete').onclick=()=>confirmDeleteFiles(batchPaths())
function confirmDeleteFiles(paths){
  if(!paths)return
  const box=modal(mbText('刪除前確認')),session=indexSession
  box.append(hint(mbText('將列入刪除 {0} 個檔案。請核對路徑，其他筆記的連結可能失效。提交前可在「變更」復原。',paths.length)))
  for(const path of paths)box.append(el('div','confirmRow',path))
  const selected=new Set(),reviewed=snapshot()
  if(paths.some(p=>db.exact.get(p)?.kind==='note')){
    const extra=el('section','cleanup')
    box.append(extra)
    if(!session?.ready)extra.append(hint(mbText('索引尚未完成，僅刪除選取的檔案。')))
    else{
      const candidates=Knowledge.exclusiveImages(work,session.graph(),paths)
      if(candidates.length){
        const list=el('div','cleanupList'),total=el('strong')
        const update=()=>{
          const bytes=candidates.reduce((n,f)=>n+(selected.has(f.path)?f.size:0),0)
          total.textContent=mbText('另刪 {0} 張圖片',selected.size)+' · '+kb(bytes)
        }
        choiceBox(extra,mbText('一併刪除專屬圖片')+' · '+candidates.length+' · '+kb(candidates.reduce((n,f)=>n+f.size,0)),false,on=>{
          selected.clear()
          for(const check of list.querySelectorAll('input')){
            check.checked=on
            if(on)selected.add(check.value)
          }
          list.hidden=total.hidden=!on
          update()
        })
        for(const f of candidates){
          const check=choiceBox(list,f.path+' · '+kb(f.size),false,on=>{
            if(on)selected.add(f.path);else selected.delete(f.path)
            update()
          })
          check.value=f.path
        }
        list.hidden=total.hidden=true
        extra.append(hint(mbText('預設保留圖片。請另查 HTML、外掛及外部引用。')),list,total)
      }else extra.append(hint(mbText('沒有可確認的專屬圖片。')))
    }
  }
  addActions(box,action(mbText('取消'),()=>$('panel').close()),action(mbText('列入刪除'),()=>{
    if(working||updating||!canEdit()||session!==indexSession)return
    if(!unchanged(reviewed)||blocking||pendingHead)return block(mbText('原文已變動，請重新檢查。'))
    const removing=[...paths,...selected]
    try{work.removeFiles(removing)}catch(e){block(e.message);return}
    pickedFiles=pickAnchor=null
    $('panel').close();sync()
    reopen(removing.includes(active)?dirname(active):active)
    toast(mbText('已暫存刪除，可在「變更」復原。'))
  },'danger'))
}
function treeActions(b,f){
  const row=el('div','treeRow')
  if(!canEdit()){row.append(b);return row}
  if(f.kind!=='dir'&&change(f)||f.kind==='dir'&&work?.dirty.some(x=>inside(x.path,f.path)))row.classList.add('touched')
  if(f.kind!=='dir')pickButton(b,f)
  if(pickedFiles){
    row.append(b);return row
  }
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
  const f=db.exact.get(path)
  if(f&&canEdit()&&matchMedia('(pointer:coarse)').matches)box.append(action(mbText('多選'),()=>{
    $('panel').close();beginBatch(f)
  },'option'))
  if(f?.kind==='note'&&path!==active&&db.exact.get(active)?.kind==='note')box.append(button(mbText('在另一側開啟'),()=>{$('panel').close();Workspace.beside(f)},'pair','option'))
  if(!canEdit())return
  const dir=db.dirs.has(path)
  if(dir){
    box.append(button(mbText('新增筆記'),()=>addItem('note',path),'note','option'))
    box.append(button(mbText('新增子資料夾'),()=>addItem('dir',path),'newFolder','option'))
  }
  box.append(button(mbText('重新命名或移動'),()=>editPath(path),'dir','option'))
  box.append(button(dir?mbText('刪除資料夾'):mbText('刪除檔案'),()=>deletePath(path),'close','option remove'))
}
function folderSelect(parent,exclude){
  const select=el('select','control');select.setAttribute('aria-label',mbText('所在資料夾'))
  for(const dir of [...db.dirs.keys()].sort()){
    if(exclude&&inside(dir,exclude))continue
    select.add(new Option(dir||mbText('我的知識庫（根目錄）'),dir))
  }
  select.value=parent
  return select
}
function pathFields(box,parent,initial,exclude){
  const input=el('input','control');input.value=initial;input.placeholder=mbText('名稱');input.autocomplete='off'
  input.setAttribute('aria-label',mbText('名稱'))
  const select=folderSelect(parent,exclude)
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
// An explicit folder preference belongs to one vault. Templates themselves
// remain ordinary notes and are read only when the user chooses Create.
function templateFields(box,choose=false){
  const key='markbay:templates:'+(sample?'sample':JSON.stringify([identity.id,current.branch]))
  const dirs=folderSelect('')
  dirs.id='templateFolder';dirs.setAttribute('aria-label',mbText('模板資料夾'))
  dirs.add(new Option(mbText('未指定'),'/'),0)
  let saved
  try{saved=localStorage.getItem(key)}catch{}
  dirs.value=saved!=null&&db.dirs.has(saved)?saved:'/'
  const label=el('label','captionLabel',mbText('模板資料夾'));label.htmlFor=dirs.id
  box.append(label,dirs)
  const templates=el('select','control')
  if(choose){
    templates.id='noteTemplate'
    const label=el('label','captionLabel',mbText('筆記模板'));label.htmlFor=templates.id
    box.append(label,templates)
  }
  function list(){
    if(!choose)return
    templates.replaceChildren(new Option(mbText('空白筆記'),''))
    for(const f of db.dirs.get(dirs.value)||[]){
      if(f.kind==='note'&&/\.md$/i.test(f.path))templates.add(new Option(basename(f.path),f.path))
    }
    templates.disabled=templates.length===1
    if(templates.disabled&&dirs.value!=='/')templates.options[0].text=mbText('空白筆記（此資料夾沒有模板）')
  }
  dirs.onchange=()=>{
    try{
      if(dirs.value==='/')localStorage.removeItem(key)
      else localStorage.setItem(key,dirs.value)
    }catch{}
    list()
  }
  list()
  return templates
}
function addItem(kind,parent=folder()){
  if(!canEdit())return
  if(!work||working||updating)return
  const box=modal(kind==='note'?mbText('新增筆記'):mbText('新增資料夾'))
  const [input,select]=pathFields(box,parent,'')
  const templates=kind==='note'?templateFields(box,true):null
  for(const field of [input,select,templates])field?.addEventListener('input',()=>box.querySelector('.failure')?.remove())
  applyBox(box,mbText('建立'),input,async()=>{
    const name=input.value.trim(),destination=select.value
    if(!name||name.includes('/'))throw Error(mbText('請輸入有效名稱。'))
    const path=join(destination,kind==='note'&&!/\.md$/i.test(name)?name+'.md':name)
    if(work.taken(path))throw Error(mbText('已經有同名項目。'))
    let text=''
    if(templates?.value){
      const from=templates.value,template=db.exact.get(from)
      if(template?.kind!=='note')throw Error(mbText('找不到連結目標'))
      const ctrl=new AbortController()
      const modal=$('panel')
      const cancel=()=>ctrl.abort()
      modal.addEventListener('close',cancel,{once:true})
      try{
        await getFile(template,ctrl.signal)
      }catch(e){if(!ctrl.signal.aborted&&input.isConnected)throw e;return}
      finally{modal.removeEventListener('close',cancel)}
      if(ctrl.signal.aborted||!modal.open||!input.isConnected||!canEdit()||working||updating)return
      if(templates.value!==from||db.exact.get(from)!==template||select.value!==destination||input.value.trim()!==name||typeof template.text!=='string')
        throw Error(mbText('原文已變動，請重新檢查。'))
      text=template.text
    }
    const f=work.create(path,kind)
    if(text)work.update(f,text)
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
  if(db.exact.get(path)?.kind==='note')return confirmDeleteFiles([path])
  const box=modal(mbText('刪除前確認'))
  const n=files.filter(f=>inside(f.path,path)).length
  box.append(hint(mbText('「{0}」共 {1} 個項目將列入刪除。其他筆記中的連結可能失效。',path,n)))
  addActions(box,action(mbText('取消'),()=>$('panel').close()),action(mbText('列入刪除'),()=>{
    work.remove(path);$('panel').close();sync()
    reopen(inside(active,path)?dirname(path):active)
  },'danger'))
}
function reopen(target=active){
  pruneHistory()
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
function changesPanel({afterCommit}={}){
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
  for(const f of work.notes)MarkdownFormat.controls(review,f,true)
  if(work.lastDeletion&&!pendingHead&&!blocking)review.append(action(mbText(work.lastDeletion.edits.length?'復原附件合併與連結更新':'復原上次批次刪除'),()=>{
    try{work.undoDeletion()}catch(e){block(e.message);return}
    sync();$('panel').close();reopen()
  }))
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
    if(afterCommit)bottom.append(hint(leaveHint(afterCommit)))
    const push=action(mbText('提交並推送'),()=>confirmPush(false,afterCommit),'primary')
    push.disabled=blocking||!!pendingHead
    if(pendingHead)bottom.append(checkLastCommit())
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
function leaveHint(afterCommit){
  return afterCommit==='signOut'?mbText('確認 GitHub 分支已更新後，將自動登出 Markbay。'):mbText('確認 GitHub 分支已更新後，將自動結束工作階段。')
}
function confirmPush(only=false,afterCommit){
  only=only===true
  if(!writable()||working||blocking||pendingHead||(only?work.dirty.length:!work.dirty.length))return
  if(!message.trim())return block(mbText('請填寫提交訊息。'))
  if(work.checkImages()){status();changesPanel({afterCommit});return}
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
  if(afterCommit)box.append(hint(leaveHint(afterCommit)))
  addActions(box,action(mbText('返回'),only?indexPanel:()=>changesPanel({afterCommit})),action(mbText('確認提交並推送'),()=>push(only,include.checked,reviewed,afterCommit),'primary'))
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
async function push(only,include,reviewed,afterCommit){
  if(!writable()||working||blocking||pendingHead||(only?work.dirty.length:!work.dirty.length)||!message.trim()||!$('panel').open)return
  const box=modal(mbText('提交至 GitHub')),session=controller.signal
  const attempt=new AbortController(),signal=attempt.signal
  const cancel=()=>attempt.abort()
  session.addEventListener('abort',cancel,{once:true})
  working=true;status();$('dismiss').disabled=true
  try{
    const {update,waiting}=Submission.progress(box,cancel)
    const verify=()=>{
      signal.throwIfAborted()
      work.checkImages()
      if(!unchanged(reviewed))throw Error(mbText('變更清單已更新，請重新確認。'))
    }
    verify()
    const over=Attachments.check([])
    if(over)throw Error(over)
    const uploads=new Map()
    const changes=reviewed.map(([f])=>{
      const change=packChange(f)
      if(change.receipt)uploads.set(change.to,{change,blob:f.blob})
      return change
    })
    if(include){
      const count=work.notes.length
      const progress=n=>update(mbText('正在準備索引'),mbText('已處理 {0} / {1} 篇筆記',n,count),n,count)
      progress(0)
      changes.push(...await Submission.bounded(signal,Submission.requestMs,mbText('準備索引逾時。可取消勾選索引後再提交。'),
        s=>indexSession.pack({signal:s,progress,uploads})))
    }
    verify()
    const data={base:sha,message,changes,confirm:current.repo+'@'+current.branch}
    if(new TextEncoder().encode(JSON.stringify(data)).length>19900000)throw Error(mbText('文字、索引和附件清單合計超出 19.9 MB。請取消勾選索引或減少變更。'))
    await Submission.upload(uploads,data,signal,update,verify)
    verify()
    if(include&&uploads.size){
      const index=changes.find(c=>c.to===Knowledge.paths.links)
      const links=JSON.parse(index.text)
      for(const file of links.files){
        const upload=uploads.get(file.path)
        if(upload)file.sha=upload.change.receipt.sha
      }
      index.text=JSON.stringify(links)
    }
    waiting()
    submitted=reviewed;pendingHead=sha
    const result=await Submission.bounded(signal,Submission.requestMs,mbText('等待 GitHub 回應逾時。'),s=>api('commit',data,s))
    signal.throwIfAborted()
    checkAfter=result.sha
    // Exit belongs to this confirmed attempt only. Keep the editor locked
    // through verification and never carry an exit over to a manual retry.
    if(afterCommit){
      update(mbText('正在核對 GitHub 分支'),target())
      const tree=await verifyBranch(signal)
      verify()
      checkIdentity(tree)
      if(!checkAfter||tree.sha!==checkAfter||!sameTarget(tree))throw problem('verify_commit')
      return leaveWorkspace(afterCommit==='signOut')
    }
  }catch(e){
    if(session.aborted)return
    checkAfter=e.candidate||checkAfter
    // A definite rejection (e.g. the branch moved before the write) must
    // not lock later edits. A candidate ID, stopped wait or lost response
    // still requires a branch check, even for an index-only submission.
    if(!checkAfter&&['revision_changed','read_only','invalid_commit','empty_commit','no_push',
      'collision','too_large','target_changed','invalid_image','reauthentication_required'].includes(e.code)){
      pendingHead='';submitted=[]
    }
    const uncertain=!!pendingHead
    const msg=uncertain?mbText('提交結果尚未確認。請先核對 GitHub 分支，再確認上次提交結果。'):
      signal.aborted?mbText('已取消提交。草稿與附件仍保留在這個分頁。'):mbText('草稿已保留。請先檢查遠端分支，再決定是否重新提交。')
    box.replaceChildren(hint(msg))
    if(!signal.aborted){
      const error=el('div','error')
      box.append(error)
      if(e.code)showError(error,e,()=>{$('panel').close();refresh()})
      else error.textContent=e.message
    }
    const actions=[]
    if(uncertain)actions.push(checkLastCommit())
    if(!only)actions.push(action(mbText('查看變更'),changesPanel))
    else if(!uncertain)actions.push(action(mbText('返回'),indexPanel))
    addActions(box,...actions)
    return
  }finally{
    session.removeEventListener('abort',cancel)
    if(!session.aborted)unlock()
  }
  $('panel').close()
  const committed=checkAfter
  await refresh()
  if(only&&sha===committed){checkAfter='';message='';toast(mbText('索引已提交'))}
  if(checkAfter)toast(mbText('已推送，請重新整理確認版本。'))
}
function checkLastCommit(){
  return action(mbText('確認上次提交結果'),()=>{$('panel').close();refresh()})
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
  LinkPreview.close()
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
  Workspace.translate()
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
