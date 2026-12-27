'use strict'
// Only install a selection once GitHub has returned a complete snapshot for it.
const picker=$('picker'), repoInput=$('pickRepo'), branchInput=$('pickBranch')
let pickerRun=null,branchRun=null,repoChoices=new Map(),branchChoices=new Map()
let switchBusy=false,warning=false
function renderSelection(pending=hasDrafts()||pendingHead){
  const mode=sample?mbText('範例'):writable()?mbText('讀寫'):mbText('唯讀')
  $('repoName').textContent=repoName()
  $('branchName').replaceChildren(el('span','',sample?mbText('僅此分頁'):current.branch||mbText('選擇儲存庫')),el('em','',sample||!current.repo?'':mode))
  $('repo').title=sample||!current.repo?mbText('選擇 GitHub 儲存庫'):target()+' · '+mode+mbText('　切換儲存庫與分支')
  $('footLink').lastChild.textContent=sample?mbText('離線範例'):!current.repo?'GitHub':current.branch+(sha?' · '+sha.slice(0,7):'')
  $('footLink').title=$('repo').title
  document.title=(pending?'● ':'')+'Markbay · '+repoName()+' · '+mode
}
function clearSelection(){
  picker.close();stopPicking()
  ticket=identity=null;current=defaultSelection()
}
function sameTarget(x){return !sample&&x.repo===current.repo&&x.branch===current.branch}
function checkIdentity(data){
  if(sameTarget(data)&&identity&&hasDrafts()&&(data.repoId!==identity.id||data.visibility!==identity.visibility))throw problem('target_changed')
}
function acceptTree(data){
  checkIdentity(data)
  if(!receiveTree(data))return false
  setSelection(data)
  startIndex(data)
  sync()
  return true
}
function setSelection(data){
  ticket=data.ticket;identity={id:data.repoId,visibility:data.visibility,canWrite:data.canWrite}
  current={repo:data.repo,branch:data.branch,mode:data.mode}
  sha=data.sha;renderSelection()
}
function stopPicking(){
  pickerRun?.abort();branchRun?.abort()
  pickerRun=branchRun=null;switchBusy=warning=false
  $('pickTitle').textContent=mbText('切換 GitHub 儲存庫')
  repoChoices.clear();branchChoices.clear()
  repoInput.replaceChildren();branchInput.replaceChildren()
  for(const id of ['destination','pickState','warnBody','warnTitle','pickHint'])$(id).replaceChildren()
  $('pickOpen').title=''
}
function pickState(msg=''){
  $('pickState').className=''
  $('pickState').textContent=msg
}
function pickError(e,retry){
  const box=$('pickState')
  box.className='error';showError(box,e,retry)
}
function choice(){return {repo:repoInput.value,branch:branchInput.value}}
function pickControls(){
  const r=repoChoices.get(repoInput.value),b=branchChoices.get(branchInput.value)
  $('pickOpen').disabled=switchBusy||!r||!b
  repoInput.disabled=switchBusy||!r;branchInput.disabled=switchBusy||!b
  const selected=choice()
  $('pickHint').textContent=!r||!b?'':(r.visibility==='public'?mbText('公開儲存庫。'):'')+
    (b.protected?mbText('此分支受保護，在 Markbay 中以唯讀開啟。'):
      r.canWrite?mbText('可編輯，檢視並確認提交後才會更新 GitHub。'):mbText('GitHub 權限僅允許閱讀。'))
  $('pickFields').hidden=warning
  $('pickWarning').hidden=!warning;$('pickReview').hidden=!warning||switchBusy
  $('pickCancel').textContent=warning&&!switchBusy?mbText('保留並返回'):mbText('取消')
  $('pickOpen').textContent=switchBusy?mbText('開啟中…'):warning?mbText('捨棄並切換'):mbText('開啟')
  $('moreRepo').disabled=$('moreBranch').disabled=switchBusy
  $('pickOpen').title=selected.repo&&selected.branch?selected.repo+' · '+selected.branch:''
}
async function loadBranches(page=1){
  branchRun?.abort();branchRun=new AbortController()
  const signal=branchRun.signal,r=repoChoices.get(repoInput.value)
  $('moreBranch').hidden=true
  if(page===1){
    branchChoices.clear();branchInput.replaceChildren()
  }
  pickControls()
  if(!r)return
  pickState(mbText('讀取分支中…'))
  try{
    const result=await api('branches',{repo:r.repo,page},signal)
    if(signal.aborted||switchBusy)return
    const pref=r.repo===current.repo&&!sample?current.branch:r.branch
    const prior=page>1?branchInput.value:pref
    for(const item of result.items)branchChoices.set(item.name,item)
    if(!branchChoices.size){pickState(mbText('這個儲存庫尚無分支，請選擇其他儲存庫。'));return}
    const names=[...branchChoices.keys()].sort((a,b)=>Number(b===r.branch)-Number(a===r.branch))
    branchInput.replaceChildren(...names.map(n=>new Option(n+(n===r.branch?mbText('  ·  預設'):''),n)))
    if(branchChoices.has(prior))branchInput.value=prior
    $('moreBranch').hidden=!result.next
    $('moreBranch').onclick=()=>loadBranches(result.next)
    pickState();pickControls()
  }catch(e){if(!signal.aborted&&!switchBusy)pickError(e,()=>loadBranches(page))}
}
async function loadRepos(offset=0){
  const signal=pickerRun.signal
  $('moreRepo').hidden=true
  pickState(mbText('讀取 GitHub 儲存庫中…'))
  try{
    const result=await api('repos',{offset},signal)
    if(signal.aborted||switchBusy)return
    for(const item of result.items){
      if(repoChoices.has(item.repo))continue
      repoChoices.set(item.repo,item)
      repoInput.add(new Option(item.repo+(item.visibility==='public'?mbText('  ·  公開'):item.visibility==='private'?mbText('  ·  私人'):''),item.repo))
    }
    if(!repoChoices.size){pickState(mbText('目前沒有可存取的儲存庫，請檢查 GitHub 授權。'));return}
    $('moreRepo').hidden=result.next==null
    $('moreRepo').onclick=()=>loadRepos(result.next)
    if(!offset){
      if(repoChoices.has(current.repo))repoInput.value=current.repo
      await loadBranches()
    }else pickState()
  }catch(e){if(!signal.aborted&&!switchBusy)pickError(e,()=>loadRepos(offset))}
}
function openPicker(){
  if(working||picker.open)return
  $('panel').close();stopPicking()
  pickerRun=new AbortController()
  $('moreRepo').hidden=$('moreBranch').hidden=true
  pickControls();picker.showModal()
  loadRepos()
}
function closePicker(){picker.close();stopPicking()}
picker.addEventListener('cancel',e=>{e.preventDefault();closePicker()})
$('pickCancel').onclick=$('pickClose').onclick=closePicker
$('pickReview').onclick=()=>{closePicker();changesPanel()}
repoInput.onchange=()=>loadBranches()
branchInput.onchange=()=>{pickState();pickControls()}
$('repo').onclick=$('footLink').onclick=openPicker
$('pickOpen').onclick=async()=>{
  if(working||switchBusy||!pickerRun)return
  const dest=choice()
  if(sameTarget(dest)&&ticket&&work&&!disconnected){closePicker();if(mobile.matches)setSidebar(false);return}
  if(hasDrafts()&&!warning){
    warning=true
    $('warnTitle').textContent=mbText('有 {0} 個尚未提交的變更',work.dirty.length)
    $('warnBody').textContent=mbText('切換儲存庫或分支會捨棄目前的草稿和未提交的附件。你可以先返回檢視變更。')
    $('destination').textContent=dest.repo+' · '+dest.branch
    pickState();pickControls();$('pickCancel').focus();return
  }
  const signal=pickerRun.signal
  // The current editor stays intact until a fresh tree has been validated.
  const before=work?snapshot():[]
  switchBusy=true;pickControls();pickState(mbText('正在確認權限及讀取檔案…'))
  try{
    const data=await api('tree',dest,signal)
    if(signal.aborted)return
    if(data.repo!==dest.repo||data.branch!==dest.branch||!['read','write'].includes(data.mode)||!Array.isArray(data.files)||!data.ticket)throw problem('target_changed')
    if(hasDrafts()&&(!warning||work.dirty.length!==before.length||snapshot().some((row,i)=>row.some((v,j)=>v!==before[i]?.[j])))){
      switchBusy=warning=false;pickControls();pickState(mbText('暫存內容已更新，請重新確認。'));return
    }
    checkIdentity(data)
    controller.abort();controller=new AbortController()
    updating=false;disconnected=false
    $('refresh').disabled=false;$('refresh').classList.remove('busy')
    $('notice').hidden=true;$('notice').replaceChildren()
    clearTimeout(noticeTimer);$('toast').hidden=true;$('toast').textContent=''
    disposePage();resetWorking()
    ticket=identity=null;files=[];db=null;sha='';active=head='';stack=[];openDirs.clear()
    $('query').value='';$('info').textContent=''
    closePicker()
    if(!acceptTree(data))return
    lastSync=new Date().toLocaleTimeString(mbText.locale(),{hour12:false})
    status()
    if(mobile.matches)setSidebar(false)
    if(!db.exact.has(active)&&!db.dirs.has(active))active=head=''
    stack=stack.filter(s=>db.dirs.has(s.path)||db.exact.has(s.path))
    const render=go(active,head,false,true)
    await render
  }catch(e){
    if(signal.aborted)return
    switchBusy=false;warning=false;pickControls()
    pickError(e,()=>{$('pickOpen').click()})
  }
}
status()
refresh()
