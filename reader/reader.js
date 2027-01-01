'use strict'
mbText.prepare(mbText.preference())
const $=id=>document.getElementById(id)
const {dirname,basename,key,resolve,catalog,split}=VaultLinks
const icons={
  pair:'M3 4h18v16H3zM12 4v16M6 8h3m6 0h3M6 12h3m6 0h3',
  newFolder:'M3 6a2 2 0 0 1 2-2h4l3 3h8a1 1 0 0 1 1 1v11H3ZM12 10v6m-3-3h6',
  diff:'M8 4h13M8 12h13M8 20h13M3 2v4M1 4h4M1 12h4M2 19l2 2m0-2-2 2',
  links:'M10 13a5 5 0 0 0 7 .5l3-3a5 5 0 0 0-7-7l-1.5 1.5M14 11a5 5 0 0 0-7-.5l-3 3a5 5 0 0 0 7 7l1.5-1.5',
  book:'M5 3h15v18H5q-2 0-2-2V5q0-2 2-2ZM3 19q0-2 2-2h15M7 3v14',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  dir:'M2 6q0-2 2-2h6l3 3h7q2 0 2 2v9q0 2-2 2H4q-2 0-2-2Z',
  note:'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6m-6 4h4',
  image:'M3 4h18v16H3zM3 17l6-6 4 4 3-3 5 5M16 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  file:'M8 12l6-6a3 3 0 0 1 4 4L9 19a5 5 0 0 1-7-7l9-9m-6 12 9-9',
  side:'M3 4h18v16H3zM9 4v16',back:'M19 12H4M11 5l-7 7 7 7',forward:'M5 12h15M13 5l7 7-7 7',
  right:'m9 6 6 6-6 6',down:'m6 9 6 6 6-6',fold:'M7 9l5-5 5 5M7 15l5 5 5-5',
  branch:'M6 3v12M6 21a3 3 0 1 1 0-6 3 3 0 0 1 0 6ZM18 9a3 3 0 1 1 0-6 3 3 0 0 1 0 6ZM9 18q9 0 9-9',
  more:'M5 12h.05M12 12h.05M19 12h.05',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 15v2',
  sync:'M20 10a8 8 0 0 0-14-4L3 9m0-5v5h5M4 14a8 8 0 0 0 14 4l3-3m0 5v-5h-5',
  close:'M5 5l14 14M19 5 5 19',list:'M8 6h13M8 12h13M8 18h13M3 6h.2M3 12h.2M3 18h.2',
  external:'M14 3h7v7M21 3 10 14M10 5H4v15h15v-6',exit:'M10 4H4v16h6M9 12h12m-5-5 5 5-5 5',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 6v6l4 2',
  shield:'M12 2 3 6v6q0 6 9 10 9-4 9-10V6zM8 12l3 3 5-6',
  alert:'M12 3 2 21h20L12 3zm0 6v5m0 3v.1',
}
function el(tag,cls='',txt=''){
  const x=document.createElement(tag)
  if(cls)x.className=cls
  if(txt)x.textContent=txt
  return x
}
function icon(name){
  const i=el('i','glyph '+name)
  i.setAttribute('aria-hidden','true')
  i.innerHTML='<svg viewBox="0 0 24 24"><path d="'+icons[name]+'"/></svg>'
  return i
}
function button(label,cb,symbol,cls=''){
  const b=el('button',cls)
  if(symbol)b.append(icon(symbol))
  if(label)b.append(el('span','',label))
  b.onclick=cb
  return b
}
function link(label,href,cls=''){
  const l=el('a',cls,label)
  l.href=href;l.target='_blank';l.rel='noreferrer noopener'
  return l
}
document.querySelectorAll('[data-icon]').forEach(x=>x.prepend(icon(x.dataset.icon)))
const defaultSelection=()=>({repo:'',branch:'',mode:'read'})
let current=defaultSelection(),ticket=null,identity=null
const writable=()=>!sample&&current.mode==='write'&&!!ticket
const rootURL=()=>'https://github.com/'+current.repo
const repoName=()=>sample?mbText('離線範例'):current.repo.split('/')[1]||'GitHub'
const target=()=>current.repo+' · '+current.branch
const repoURL=f=>rootURL()+'/blob/'+sha+'/'+(f.base?.path||f.path).split('/').map(encodeURIComponent).join('/')
const kb=n=>n>=1048576?(n/1048576).toFixed(1)+' MB':n>1024?Math.ceil(n/1024)+' KB':n+' B'
const title=f=>basename(f.path).replace(/\.md$/i,'')
let files=[],db=null,sha='',lastSync='',active='',head='',stack=[],future=[],openDirs=new Set(),headers=[],serial=0
let controller=new AbortController(),pageCtrl=new AbortController(),urls=new Set(),observer,queue=[],running=0,pausedUntil=0
let updating=false,disconnected=false,noticeTimer
const retryTimers=new Set()
const mobile=matchMedia('(max-width:850px)')
function toast(text){
  $('toast').textContent=text;$('toast').hidden=false
  clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('toast').hidden=true,3200)
}
const messages={
  expired:'工作階段已過期，請重新整理後再試。',no_push:'GitHub 目前不允許寫入，請重新整理確認權限。',no_repository:'找不到可存取的儲存庫。',no_branch:'找不到此分支，請重新選擇。',target_changed:'儲存庫或可見度已變更，已停止提交。',read_only:'此分支目前為唯讀。',
  invalid_commit:'請檢查路徑、檔案格式及提交大小。',empty_commit:'沒有內容差異。',verify_commit:'尚未確認提交結果，請重新檢查 GitHub。',collision:'遠端路徑衝突，請重新整理。',too_large:'資料超出單次提交上限。',json:'請縮小提交內容。',login:'請重新登入私人網站。',reauthentication_required:'需要登入並連接 GitHub。',
  no_installation:'請在 GitHub 個人帳號安裝 Markbay 使用的 GitHub App，並授予 Contents 讀取權限。',
  encoding:'筆記並非有效的 UTF-8 文字，已停止開啟。',tool_not_allowed:'GitHub 未授權此操作，請確認 App 權限。',
  upstream_error:'GitHub 暫時無法連線，請稍後再試。',
  revision_changed:'遠端檔案版本已變動，請重新整理清單。',partial_tree:'GitHub 回傳的清單不完整，已停止載入。',
  rate_limited:'讀取次數已達限制，請稍後再試。',tool_error:'GitHub 操作失敗，請檢查儲存庫、分支及授權。',
  network:'無法連到伺服器，請確認網路狀態。',lfs:'此檔案使用 Git LFS，請到 GitHub 開啟。',
  unavailable:'檔案太大，請到 GitHub 開啟。',invalid_image:'無法解碼圖片，請到 GitHub 開啟。',
  request_context_expired:'本次連線已逾時，請重新整理。'
}
function problem(code,extra={}){
  return Object.assign(new Error(mbText(messages[code])||mbText('讀取失敗，請稍後再試。')),{code,signIn:extra.signIn,requestId:extra.requestId,candidate:extra.candidate})
}
async function api(op,query,signal){
  if(Date.now()<pausedUntil)throw problem('rate_limited')
  if(op==='tree'&&!query.repo)query=current.repo?{repo:current.repo,branch:current.branch}:{}
  if(op==='file'||op==='history'||op==='commit'||op==='attachments')query={...query,ticket}
  let response
  try{
    response=await fetch('/api/vault/'+op,{method:'POST',mode:'same-origin',credentials:'same-origin',redirect:'error',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(query),signal})
  }catch(e){if(signal.aborted)throw e;throw problem('network')}
  if(response.ok&&/^(image\/|application\/pdf)/.test(response.headers.get('content-type')))return response.blob()
  const data=await response.json().catch(()=>null)
  if(!response.ok||data?.ok!==true){
    if(data?.retryAfterMs)pausedUntil=Date.now()+data.retryAfterMs
    throw problem(data?.code||'upstream_error',data||{})
  }
  return data
}
async function getFile(f,s){
  if(f.blob)return f.blob
  if(f.text!==undefined)return {text:f.text}
  const base=f.base||f
  const data=await api('file',{path:base.path,sha:base.sha},s)
  if(!s.aborted&&f.kind==='note'&&typeof data.text==='string'){
    f.original=data.text
    if(f.text===undefined)f.text=data.text
    return {text:f.text}
  }
  return data
}
function showError(where,e,cb,stale=false){
  where.hidden=false
  where.replaceChildren(icon('alert'),el('span','',(stale?mbText('仍顯示上次的版本。'):'')+e.message))
  if(e.requestId)where.append(el('small','',mbText('請求編號 ')+e.requestId))
  if(e.code==='reauthentication_required'||e.code==='login'){
    const draft=hasDrafts()
    const a=el('a','primary',draft?mbText('在新分頁重新登入'):mbText('重新登入'))
    a.href='/auth/login';a.target=draft?'_blank':'_top';a.rel='noopener';where.append(a)
    if(draft)where.append(button(mbText('登入後重新整理'),()=>{$('panel').close();refresh()},'sync','soft'))
  }else{
    const retry=button(e.code==='revision_changed'?mbText('重新整理'):mbText('重試'),e.code==='revision_changed'?refresh:cb,'sync','soft')
    where.append(retry)
    if(pausedUntil>Date.now()){
      retry.disabled=true;const delay=pausedUntil-Date.now()
      retry.lastChild.textContent=mbText('{0} 秒後可重試',Math.ceil(delay/1000))
      const retryTimer=setTimeout(()=>{retryTimers.delete(retryTimer);retry.disabled=false;retry.lastChild.textContent=mbText('重試')},delay)
      retryTimers.add(retryTimer)
    }
  }
}
function loading(message){
  const box=el('div','loading',message)
  const i=icon('sync');i.classList.add('spin');box.prepend(i)
  $('page').replaceChildren(box)
}
function disposePage(){
  window.Sources?.leave()
  dropEditor();serial++;pageCtrl.abort();pageCtrl=new AbortController()
  observer?.disconnect();observer=null
  queue=[];running=0
  $('view').close();$('zoom').replaceChildren();$('imageTitle').textContent=''
  for(const url of urls)URL.revokeObjectURL(url)
  urls.clear();headers=[]
  $('outline').hidden=true
  $('page').replaceChildren()
  $('scroll').scrollTop=0
}
function closeSession(reason=mbText('已結束本次閱讀')){
  clearSelection();resetWorking();disconnected=true;controller.abort();updating=false
  for(const retryTimer of retryTimers)clearTimeout(retryTimer)
  retryTimers.clear()
  disposePage();$('panel').close();$('panelBody').replaceChildren()
  files=[];db=null;sha='';lastSync='';active='';head='';stack=[];openDirs.clear()
  $('query').value='';$('tree').replaceChildren();$('crumb').replaceChildren()
  $('crumb').removeAttribute('title');$('panelTitle').textContent=''
  $('treeHeading').textContent=mbText('檔案總管');$('foldTree').hidden=false
  clearTimeout(noticeTimer);$('toast').textContent='';$('toast').hidden=true
  if(mobile.matches)setSidebar(false)
  $('notice').replaceChildren();$('notice').hidden=true
  navigationButtons();$('noteCount').textContent='';$('status').textContent=mbText('未連線')
  $('footLink').lastChild.textContent='GitHub';$('info').textContent=''
  $('refresh').disabled=false;$('refresh').classList.remove('busy')
  const box=el('section','empty')
  box.append(icon('shield'),el('h2','',reason),el('p','',mbText('已清除本頁的筆記、檔案清單及圖片。')),button(mbText('重新連線'),refresh,'sync','primary'))
  $('page').append(box)
}
window.addEventListener('pagehide',()=>closeSession())
function layoutTree(){
  const root=$('tree'),q=key($('query').value.trim()),list=document.createDocumentFragment()
  root.replaceChildren()
  $('treeHeading').textContent=q?mbText('搜尋結果'):mbText('檔案總管')
  $('foldTree').hidden=!!q
  $('root').classList.toggle('selected',active==='')
  if(!db)return
  batchStatus()
  if(knowledgeTree(q))return
  function row(f,d){
    if(f.unused||f.kind==='dir'&&db.dirs.get(f.path)?.length&&db.dirs.get(f.path).every(child=>child.unused)&&!files.some(x=>x.path===f.path))return
    const dir=f.kind==='dir',expanded=openDirs.has(f.path)
    const b=button('',e=>{
      if(dir&&!q){
        if(expanded)openDirs.delete(f.path);else openDirs.add(f.path)
        layoutTree()
      }else go(f.path)
    },null,'treeItem'+(active===f.path?' selected':''))
    b.title=f.path
    b.style.paddingLeft=Math.min(d*14+5+(dir?0:20),110)+'px'
    if(dir){
      b.append(icon(expanded?'down':'right'));b.setAttribute('aria-expanded',String(expanded))
    }
    b.append(icon(f.kind))
    const body=el('span','treeName',title(f))
    if(q)body.append(el('small','',dirname(f.path)||mbText('根目錄')))
    b.append(body)
    if(f.path===active)b.setAttribute('aria-current','page')
    list.append(treeActions(b,f))
    if(dir&&expanded&&!q)for(const child of db.dirs.get(f.path))row(child,d+1)
  }
  const entries=q?files.filter(f=>key(f.path).includes(q)):db.dirs.get('')
  for(const f of entries)row(f,0)
  if(q&&!entries.length)list.append(el('p','none',mbText('找不到符合的檔案')))
  root.append(list)
}
function reveal(path){
  let p=dirname(path)
  while(p){openDirs.add(p);p=dirname(p)}
}
function crumb(){
  navigationButtons()
  const line=$('crumb')
  line.replaceChildren();line.removeAttribute('title')
  if(!active){line.append(el('span','filename',mbText('我的知識庫')));return}
  const parts=active.split('/'),name=parts.pop()
  const folders=el('div','parents')
  for(const [i,p] of parts.entries()){
    folders.append(button(p,()=>go(parts.slice(0,i+1).join('/'))),icon('right'))
  }
  line.append(folders,el('span','filename',name));line.title=active
}
function counts(list){
  return [list.filter(f=>f.kind==='note').length,list.filter(f=>f.kind==='image').length,list.filter(f=>f.kind==='file').length]
}
function directory(dir){
  const items=db.dirs.get(dir).filter(f=>!f.unused),folders=items.filter(f=>f.kind==='dir'),loose=items.filter(f=>f.kind!=='dir')
  const list=dir?files.filter(f=>f.path.startsWith(dir+'/')):files
  const [notes,images,docs]=counts(list)
  const wrap=el('section','directory')
  const label=el('div','kicker',dir?mbText('資料夾'):sample?'Markbay':current.repo.split('/')[0]+' / GitHub')
  label.prepend(icon(dir?'dir':'branch'))
  wrap.append(label,el('h1','',dir?basename(dir):repoName()))
  const facts=el('div','facts')
  for(const [label,type] of [[mbText.count(notes,' 篇筆記'),'note'],[mbText.count(images,' 張圖片'),'image'],[mbText.count(docs,' 份附件'),'file']]){
    const item=el('span','',label);item.prepend(icon(type));facts.append(item)
  }
  wrap.append(facts)
  const group=(name,list,folder)=>{
    if(!list.length)return
    const top=el('h2','groupTitle',name)
    top.append(el('span','',String(list.length)))
    wrap.append(top)
    const grid=el('div',folder?'folders':'fileList')
    for(const f of list){
      const b=button(title(f),()=>go(f.path),f.kind,folder?'folderCard':'fileRow')
      b.title=f.path
      if(folder){
        const [n,i,d]=counts(files.filter(x=>x.path.startsWith(f.path+'/')))
        b.append(el('small','',n?mbText.count(n,' 篇'):mbText.count(i+d,' 個檔案')))
      }else b.append(el('small','',kb(f.size)))
      grid.append(b)
    }
    wrap.append(grid)
  }
  group(mbText('資料夾'),folders,true);group(mbText('檔案'),loose,false)
  if(!items.length)wrap.append(el('p','none',mbText('這個目錄目前沒有可顯示的檔案。')))
  $('page').replaceChildren(wrap)
  $('info').textContent=mbText.count(notes,' 篇筆記')
}
function verifyBranch(signal){
  return Submission.bounded(signal,30_000,mbText('核對分支逾時，請稍後再確認。'),s=>api('tree',{},s))
}
async function refresh(){
  if(updating||working)return
  if(sample&&hasDrafts())return toast(mbText('請先捨棄離線範例的變更。'))
  updating=true;disconnected=false
  controller.abort();controller=new AbortController()
  const signal=controller.signal
  $('refresh').disabled=true;$('refresh').classList.add('busy')
  $('notice').hidden=true;$('status').textContent=mbText('正在讀取 GitHub…')
  if(!db){crumb();loading(mbText('正在讀取知識庫…'))}
  try{
    const data=pendingHead?await verifyBranch(signal):await api('tree',{},signal)
    if(signal.aborted)return
    if(!acceptTree(data))return
    lastSync=new Date().toLocaleTimeString(mbText.locale(),{hour12:false})
    $('status').textContent=mbText('已讀取 · ')+lastSync
    $('noteCount').textContent=counts(files)[0]
    renderSelection()
    if(active&&!db.exact.has(active)&&!db.dirs.has(active))active=''
    pruneHistory()
    await go(active,head,false,true)
  }catch(e){
    if(signal.aborted)return
    $('status').textContent=db?mbText('上次讀取 · ')+lastSync:mbText('連線失敗')
    if(!db){
      const box=el('section','empty')
      box.append(icon('lock'),el('h2','',repoName()),el('p','',(current.branch?current.branch+' · ':'')+mbText('可改選其他儲存庫或分支。')))
      const err=el('div','error');box.append(err);$('page').replaceChildren(box)
      showError(err,e,refresh);setupHelp(box,e)
    }else showError($('notice'),e,refresh,true)
  }finally{
    if(!signal.aborted){
      updating=false;$('refresh').disabled=false;$('refresh').classList.remove('busy')
      if(hasDrafts()&&$('notice').hidden)status()
    }
  }
}
function openZoom(src,caption){
  const img=el('img');img.alt=caption;img.src=src
  $('imageTitle').textContent=caption;$('zoom').replaceChildren(img);$('view').showModal()
}
function runImages(){
  while(queue.length&&running<2){
    const fn=queue.shift(),round=serial
    running++
    fn().finally(()=>{if(round===serial){running--;runImages()}})
  }
}
function renderImage(f,alt='',width=0){
  const outer=el('span','photo')
  const signal=pageCtrl.signal
  const loading=el('span','imageWait',alt||basename(f.path));loading.prepend(icon('image'));outer.append(loading)
  async function load(){
    outer.replaceChildren(loading)
    try{
      const blob=await getFile(f,signal)
      if(signal.aborted)return
      if(!(blob instanceof Blob)||blob.size!==f.size)throw problem('invalid_image')
      const src=URL.createObjectURL(blob);urls.add(src)
      const img=el('img');img.alt=alt||basename(f.path);img.src=src
      img.decoding='async'
      if(width>0&&width<4096)img.style.maxWidth='min(100%, '+width+'px)'
      const b=button('',()=>openZoom(src,img.alt),null,'showImg')
      b.title=mbText('放大圖片');b.append(img)
      img.onerror=()=>{if(!signal.aborted)failed(problem('invalid_image'))}
      outer.replaceChildren(b)
    }catch(e){if(!signal.aborted)failed(e)}
  }
  function failed(e){
    const box=el('span','imageError')
    showError(box,e,()=>{queue.push(load);runImages()})
    box.prepend(el('strong','',basename(f.path)));box.append(link(mbText('在 GitHub 開啟'),repoURL(f)))
    outer.replaceChildren(box)
  }
  if(!observer){
    observer=new IntersectionObserver(entries=>{
      for(const item of entries){
        const element=item.target
        if(!item.isIntersecting||!element.isConnected)continue
        observer.unobserve(element)
        queue.push(element.loadFromRepo);runImages()
      }
    },{root:$('scroll'),rootMargin:'100px 0px'})
  }
  outer.loadFromRepo=load;observer.observe(outer)
  return outer
}
function followTarget(hit,beside=false){
  if(beside&&hit.file?.kind==='note')return Workspace.beside(hit.file,hit.head)
  if(hit.file&&/\.pdf$/i.test(hit.file.path)&&window.Sources?.openPDF(hit.file,hit.head))return
  if(hit.choices){
    const box=openPanel(mbText('選擇同名筆記'))
    for(const f of hit.choices)box.append(button(f.path,()=>{$('panel').close();go(f.path,hit.head)},'note','option'))
  }else if(hit.file.path===active&&hit.head)jump(hit.head)
  else go(hit.file.path,hit.head)
}
function externalURL(raw){
  try{
    const u=new URL(raw)
    if(u.protocol==='https:'||u.protocol==='http:')return u.href
  }catch{}
  return null
}
function resolveNode(raw,label,embed,wiki=false,width){
  const url=externalURL(raw)
  if(url){
    const a=link(label||(embed?mbText('外部圖片'):raw),url,'outLink')
    a.append(icon('external'));a.title=mbText('另開外部連結');return a
  }
  const hit=resolve(db,active,raw,wiki)
  if(!hit||(!hit.file&&!hit.choices)){
    const x=el('span','missing',label||raw||mbText('找不到連結'))
    x.title=mbText('找不到目標 · ')+raw
    if(!embed)x.dataset[wiki?'wiki':'local']=raw
    return x
  }
  if(embed&&hit.file?.kind==='image')return renderImage(hit.file,label,width)
  const btn=button(label||(hit.file?title(hit.file):raw),e=>followTarget(hit,e.shiftKey),null,'internalLink')
  btn.title=hit.file?.path||raw
  if(!embed)btn.dataset[wiki?'wiki':'local']=raw
  return btn
}
function escapeMD(s){return s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')}
marked.use({extensions:[{
  name:'wikilink',level:'inline',
  start(src){return src.search(/!?\[\[/)},
  tokenizer(src){
    const m=/^(!?)\[\[([^\]\n]+)\]\]/.exec(src)
    if(m)return {type:'wikilink',raw:m[0],embed:!!m[1],data:m[2]}
  },
  renderer(t){return '<span data-ref="'+escapeMD(t.data)+'" data-embed="'+Number(t.embed)+'"></span>'}
}]})
const renderer=new marked.Renderer()
renderer.html=({text})=>/^<br\s*\/?>$/i.test(text)?'<br>':escapeMD(text)
const tags=new Set('p br mark em strong del h1 h2 h3 h4 h5 h6 hr ol ul li table tr th td thead tbody blockquote pre code'.split(' '))
// Use an inert parser and rebuild known nodes. Never adopt raw GitHub HTML,
// CSS, scripts, remote image sources, or untrusted event attributes.
function clean(n){
  if(n.nodeType===3)return document.createTextNode(n.data)
  if(n.nodeType!==1)return document.createTextNode('')
  const tag=n.localName
  if((tag==='span'||tag==='div')&&n.dataset.mb)return Notation.node(n)
  if(tag==='span'&&n.hasAttribute('data-ref')){
    const [path,alias]=n.dataset.ref.split('|')
    const embed=n.dataset.embed==='1'
    return resolveNode(path.trim(),embed?'':alias||basename(path),embed,true,parseInt(alias))
  }
  if(tag==='a')return resolveNode(n.getAttribute('href')||'',n.textContent,false)
  if(tag==='img')return resolveNode(n.getAttribute('src')||'',n.getAttribute('alt')||'',true)
  if(tag==='input')return el('span','check',n.hasAttribute('checked')?'☑ ':'☐ ')
  if(!tags.has(tag))return document.createTextNode(n.textContent)
  const out=el(tag)
  if(tag==='ol'&&n.start>1)out.start=n.start
  if((tag==='th'||tag==='td')&&['left','right','center'].includes(n.align))out.style.textAlign=n.align
  for(const child of n.childNodes)out.append(clean(child))
  if(tag==='table'){const wrap=el('div','tableScroll');wrap.append(out);return wrap}
  return out
}
function properties(yaml){
  const d=el('details','properties'),summary=el('summary','', mbText('屬性'))
  summary.append(el('small','','YAML'));d.append(summary)
  try{
    if(yaml.length>40000||/(?:^|\s)[&*][\w-]+/.test(yaml))throw Error()
    const props=jsyaml.load(yaml,{schema:jsyaml.CORE_SCHEMA})
    if(!props||typeof props!=='object'||Array.isArray(props))throw Error()
    for(const [name,value] of Object.entries(props)){
      const row=el('div','prop'),values=el('span')
      for(const v of [].concat(value)){
        const s=v===null?'—':typeof v==='object'?JSON.stringify(v):String(v)
        values.append(el('span',Array.isArray(value)?'tag':'',s))
      }
      row.append(el('span','propKey',name),values);d.append(row)
    }
  }catch{d.append(el('pre','',yaml))}
  return d
}
function jump(name){
  const norm=t=>key(t).trim().replace(/[\s-]+/g,'-')
  const entry=headers.find(t=>norm(t.label)===norm(name))
  if(!entry)return toast(mbText('找不到指定的標題'))
  for(let parent=entry.node.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true
  entry.node.open=true;entry.node.scrollIntoView({block:'start'})
}
function renderDoc(f,md){
  const article=el('article','noteBody')
  const {body,yaml}=split(md)
  if(yaml)article.append(properties(yaml))
  if(!body.trim())article.append(el('p','none',mbText('這篇筆記目前沒有內文。')))
  const tmp=el('template')
  tmp.innerHTML=marked.parse(body,{renderer,gfm:true,breaks:true})
  const groups=[{rank:0,node:article}]
  for(const n of tmp.content.childNodes){
    if(n.nodeType===3&&!n.data.trim())continue
    const item=clean(n)
    if(/^H[1-6]$/.test(item.tagName)){
      const rank=Number(item.tagName[1])
      while(groups.at(-1).rank>=rank)groups.pop()
      const node=el('details','section'),summary=el('summary')
      node.open=true
      summary.append(icon('right'),item);node.append(summary)
      groups.at(-1).node.append(node)
      const entry={rank,node,label:item.textContent.trim()}
      headers.push(entry);groups.push(entry)
    }else groups.at(-1).node.append(item)
  }
  for(const p of article.querySelectorAll('p')){
    const next=p.nextElementSibling
    if(!p.querySelector('.photo')||!next?.matches('p')||next.children.length!==1||!next.firstElementChild.matches('em'))continue
    next.classList.add('caption')
  }
  footnotes(article)
  $('page').replaceChildren(article)
  LinkPreview.bind(article,f,pageCtrl.signal)
  const ready=Notation.show(article,Engines.draw)
  window.Sources?.note(f)
  $('outline').hidden=!headers.length
  $('info').textContent=body.replace(/\s/g,'').length.toLocaleString()+mbText(' 字元 · ')+kb(f.size)
  if(head)jump(head)
  return ready
}
function navigationButtons(){
  $('back').disabled=!stack.length
  $('forward').disabled=!future.length
}
function pruneHistory(){
  const valid=s=>db.dirs.has(s.path)||db.exact.has(s.path)
  stack=stack.filter(valid);future=future.filter(valid)
  navigationButtons()
}
function recordVisit(list){
  // Hold only position data, never a second copy of a draft.
  list.push({path:active,scroll:$('scroll').scrollTop,editing,position:frame?.contentWindow?.tabState?.()})
  if(list.length>50)list.shift()
}
function travel(back){
  if(!db||working||updating)return
  pruneHistory()
  const visit=(back?stack:future).pop()
  if(!visit)return
  recordVisit(back?future:stack)
  // A heading led to this note originally. Its current scroll position wins.
  go(visit.path,'',false,false,visit)
}
async function go(path='',anchor='',push=true,keepShell=false,visit){
  if(!db){if(!updating&&!disconnected)refresh();return}
  if(!db.dirs.has(path)&&!db.exact.has(path))return
  if(working&&!keepShell)return
  if(push&&path!==active){recordVisit(stack);future=[]}
  const tab=Workspace.enter(db.exact.get(path))
  if(tab&&visit){
    tab.editing=visit.editing
    tab.scroll=visit.scroll
    if(visit.position){tab.position=visit.position;tab.raw=visit.position.raw}
  }
  const editNext=canEdit()&&tab?.editing
  active=path;head=anchor
  Workspace.paint()
  disposePage()
  const signal=pageCtrl.signal
  if(mobile.matches&&!keepShell)setSidebar(false)
  if(!keepShell)$('query').value=''
  $('info').textContent=''
  reveal(active);layoutTree();crumb()
  $('tree').querySelector('[aria-current]')?.scrollIntoView({block:'nearest'})
  if(db.dirs.has(path)){directory(path);if(visit)$('scroll').scrollTop=visit.scroll;return}
  const f=db.exact.get(path)
  if(f.kind!=='note'){
    const wrap=el('section','attachment')
    wrap.append(el('h1','',basename(f.path)),el('small','',kb(f.size)))
    if(f.kind==='image')wrap.append(renderImage(f))
    else wrap.append(el('p','none',mbText('此附件可在 GitHub 檢視或下載。')))
    const a=link(mbText('在 GitHub 開啟'),repoURL(f),'soft')
    a.prepend(icon('external'));if(f.base&&!sample)wrap.append(a);$('page').append(wrap)
    return
  }
  loading(mbText('讀取筆記…'))
  try{
    const data=await getFile(f,signal)
    if(signal.aborted)return
    $('edit').hidden=!canEdit();$('refs').hidden=false
    if(editNext)mountEditor(f,tab.raw,anchor)
    else{
      const ready=renderDoc(f,data.text)
      if(!anchor)Notation.restore($('page').firstElementChild,$('scroll'),tab.scroll||0,ready)
    }
  }catch(e){
    if(signal.aborted)return
    const wrap=el('section','empty')
    const err=el('div','error')
    wrap.append(el('h2','',title(f)),err,link(mbText('在 GitHub 開啟'),repoURL(f)))
    $('page').replaceChildren(wrap)
    showError(err,e.code?e:problem('upstream_error'),()=>go(f.path,anchor,false))
  }
}
function openPanel(label){
  $('panelTitle').textContent=label
  $('panelBody').replaceChildren()
  if(!$('panel').open)$('panel').showModal()
  return $('panelBody')
}
function options(){
  const box=openPanel(mbText('工作區'))
  const intro=el('div','intro')
  if(db&&active)MarkdownFormat.controls(box,db.exact.get(active))
  if(db&&active&&!updating)fileButtons(box,active)
  intro.append(el('b','',sample?mbText('離線範例'):current.repo),el('p','', (sample?mbText('分頁暫存'):current.branch+' · '+(writable()?mbText('讀寫'):mbText('唯讀')))+(sha?' · '+sha.slice(0,7):'')),el('p','',mbText('工作區沒有閒置時限。草稿和附件只暫存在本分頁，關閉前請先提交。')))
  const language=el('label','language')
  const select=el('select','control')
  select.id='language'
  select.add(new Option(mbText('自動偵測'),'auto'))
  select.add(new Option('English','en'))
  select.add(new Option('繁體中文','zh-TW'))
  select.value=mbText.preference()
  select.disabled=working||updating
  select.onchange=()=>switchLanguage(select.value)
  language.append(el('span','','Language · 語言'),select)
  box.append(language)
  box.append(intro,button(mbText("切換儲存庫與分支"),openPicker,"branch","option"))
  const repo=link(mbText('在 GitHub 開啟儲存庫'),rootURL(),'option');repo.prepend(icon('external'))
  if(!sample&&current.repo)box.append(repo)
  if(work)box.append(button(mbText('附件管理'),AssetLibrary.open,'file','option'))
  if(work)box.append(button(mbText('索引與連結設定'),indexPanel,'links','option'))
  box.append(button(mbText('檢視變更'),changesPanel,'diff','option'))
  box.append(button(mbText('結束工作階段'),()=>requestClose(false),'shield','option'))
  box.append(button(mbText('登出 Markbay'),()=>requestClose(true),'exit','option'))
}
$('outline').onclick=()=>{
  const panel=openPanel(mbText('筆記大綱')),tools=el('div','foldActions')
  for(const [label,depth] of [[mbText('全部展開'),0],[mbText('收合 H1'),1],[mbText('收合 H2'),2],[mbText('收合 H3'),3]]){
    const b=button(label,()=>{for(const h of headers)h.node.open=h.rank!==depth;$('panel').close()},null,'soft')
    b.disabled=!!depth&&!headers.some(h=>h.rank===depth);tools.append(b)
  }
  panel.append(tools)
  for(const h of headers){
    const b=button(h.label,()=>{$('panel').close();jump(h.label)},null,'option')
    b.style.paddingLeft=(h.rank-1)*13+8+'px';panel.append(b)
  }
}
$('menu').onclick=$('accountMenu').onclick=options
$('dismiss').onclick=()=>$('panel').close()
$('panel').onclose=()=>$('panelBody').replaceChildren()
$('closeImg').onclick=()=>$('view').close()
$('view').onclose=()=>$('zoom').replaceChildren()
for(const d of [$('panel'),$('view')])d.addEventListener('click',e=>{if(e.target===d)d.close()})
$('refresh').onclick=refresh
$('home').onclick=$('root').onclick=()=>go()
$('back').onclick=()=>travel(true)
$('forward').onclick=()=>travel(false)
$('query').oninput=()=>{facet='files';layoutTree()}
$('query').onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing&&$('query').value)$('tree').querySelector('.result')?.click()
  if(e.key==='Escape'){if(pickedFiles)return endBatch();$('query').value='';layoutTree()}
}
$('foldTree').onclick=()=>{openDirs.clear();layoutTree()}
function setSidebar(open){
  document.body.classList.toggle('closed',!open)
  $('side').setAttribute('aria-expanded',String(open))
  $('shade').hidden=!open||!mobile.matches
  document.querySelector('main').inert=open&&mobile.matches
}
$('hide').onclick=$('shade').onclick=()=>setSidebar(false)
$('side').onclick=()=>setSidebar(document.body.classList.contains('closed'))
window.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]'))return
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();changesPanel()}
  if(e.key==='/'&&!e.target.closest('input,textarea,select,[contenteditable]')){e.preventDefault();setSidebar(true);$('query').focus()}
  if(e.key==='Escape'&&pickedFiles&&e.target!==$('query'))return endBatch()
  if(e.key==='Escape'&&mobile.matches&&e.target!==$('query'))setSidebar(false)
})
const grip=$('grip'),nav=$('sidebar')
let resize
function sizeKey(){return mobile.matches?'markbay:drawerWidth':'markbay:sidebarWidth'}
function width(w,remember=false){
  const min=mobile.matches?Math.min(240,innerWidth*.8):190
  const max=mobile.matches?Math.min(484,innerWidth*.92):Math.min(540,innerWidth-424)
  w=Math.round(Math.min(max,Math.max(min,w||(mobile.matches?Math.min(345,innerWidth*.85):248))))
  nav.style.width=w+'px'
  for(const [k,v] of Object.entries({now:w,min,max}))grip.setAttribute('aria-value'+k,v)
  if(remember)try{localStorage.setItem(sizeKey(),String(w))}catch{}
}
function restored(){let w;try{w=Number(localStorage.getItem(sizeKey()))}catch{}width(w)}
grip.onpointerdown=e=>{
  if(e.button!==0)return
  e.preventDefault();resize={x:e.clientX,w:nav.offsetWidth}
  grip.setPointerCapture(e.pointerId);document.body.classList.add('resizing')
}
grip.onpointermove=e=>{if(resize)width(resize.w+e.clientX-resize.x)}
grip.onlostpointercapture=()=>{if(resize)width(nav.offsetWidth,true);resize=null;document.body.classList.remove('resizing')}
grip.ondblclick=()=>width(0,true)
grip.onkeydown=e=>{
  if(['ArrowRight','ArrowLeft','Enter'].includes(e.key))width(e.key==='Enter'?0:nav.offsetWidth+(e.key==='ArrowRight'?16:-16),true)
}
mobile.addEventListener('change',()=>{restored();setSidebar(!mobile.matches&&$('sourcePane').hidden)})
window.addEventListener('resize',()=>{if(!resize)restored()})
restored();setSidebar(!mobile.matches)
