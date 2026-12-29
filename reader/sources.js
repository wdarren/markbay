'use strict'
// Shared reference dock. No third-party document or player is opened on note load.
window.Sources=(()=>{
  const pane=$('sourcePane'),toggle=$('sourceToggle'),splitter=$('sourceSplit'),desk=$('desk')
  const txt=(zh,en)=>mbText.isEnglish()?en:zh
  const fileNow=()=>db?.exact.get(active)
  const editor=()=>editing&&frame?.contentWindow
  const enabled=()=>!working&&fileNow()?.kind==='note'
  const topRow=el('div','sourceTabs'),body=el('div','sourceBody'),bottom=el('div','sourceQuick')
  const tabs={},views={},modules={}
  let kind='',notePath='',session=null,refreshTimer,oldSide=false,portrait=54,landscape=44
  const buttonFor=(name,fn,cls='')=>{
    const b=button(name,fn,null,cls)
    b.type='button';b.onmousedown=e=>e.preventDefault()
    return b
  }
  function download(url,kind,signal){
    return new Promise((resolve,reject)=>{
      const job=new Worker('/download.js')
      const finish=value=>{
        clearTimeout(timeout);signal?.removeEventListener('abort',stop);job.terminate()
        value?resolve(value):reject(Error('unavailable'))
      }
      const stop=()=>finish(null)
      const timeout=setTimeout(stop,kind==='pdf'?25000:9000)
      job.onmessage=e=>finish(e.data);job.onerror=stop
      signal?.addEventListener('abort',stop,{once:true})
      if(signal?.aborted)stop()
      else job.postMessage({url,kind})
    })
  }
  // Keep playback and page positions through dock changes, only in this workspace.
  const positions=new Map()
  function progress(id,value){
    if(value===undefined)return positions.get(id)||0
    positions.set(id,value)
  }
  function reset(){
    close()
    positions.clear()
    notePath=''
  }
  function insert(md,block=false,blob){
    if(!enabled()||!canEdit())return false
    document.body.classList.remove('sourceFocus')
    if(!editing){
      const path=active
      mountEditor(fileNow())
      frame.addEventListener('load',()=>{if(path===active&&editing)insert(md,block,blob)},{once:true})
      return true
    }
    if(!editor()?.insertCitation){toast(txt('編輯器準備中','Editor is loading'));return false}
    return blob?editor().addClip(blob,md):editor().insertCitation(md,block)
  }
  async function stageSlides(blocks,name,valid){
    const currentNote=fileNow(),draft=work
    const ready=()=>valid()&&enabled()&&canEdit()&&!updating&&!switchBusy&&work===draft&&currentNote===fileNow()&&session===work
    if(!ready())throw Error('busy')
    const create=name!==undefined
    let path=active
    if(create){
      name=name.trim().replace(/\.md$/i,'')
      path=join(dirname(active),name+'.md')
      if(!name||name.includes('/')||!FolioModel.safe(path)||draft.taken(path))throw Error('path')
    }else if(!editing){
      mountEditor(currentNote)
      await new Promise(resolve=>{
        const timeout=setTimeout(resolve,8000)
        frame.addEventListener('load',()=>{clearTimeout(timeout);resolve()},{once:true})
      })
    }
    if(!ready()||!create&&!editor()?.insertCitation)throw Error('busy')
    const {md,images}=PptxNotes.plan(draft,path,blocks,create)
    const staged=[],last=draft.lastMove
    try{
      for(const {path,blob} of images)staged.push(draft.create(path,'image',blob))
      if(create){
        const note=draft.create(path,'note')
        staged.push(note);draft.update(note,md+'\n')
      }
      sync()
      if(!create&&!editor().insertCitation(md,true))throw Error('busy')
    }catch(err){
      for(const f of staged)draft.discard(f)
      draft.lastMove=last;sync()
      throw err
    }
    document.body.classList.remove('sourceFocus')
    if(create){
      await go(path)
      if(!editing&&draft===work&&active===path)mountEditor(fileNow())
    }
    toast(txt('已暫存，請在「變更」檢查。','Staged for review in Changes.'))
  }
  function schedule(){
    clearTimeout(refreshTimer)
    refreshTimer=setTimeout(()=>{if(!pane.hidden)modules[kind]?.refresh?.()},250)
  }
  function note(f){
    if(notePath&&notePath!==f.path)close()
    notePath=f.path;toggle.hidden=false
    if(!pane.hidden)schedule()
  }
  function leave(){
    toggle.hidden=true
    if(active!==notePath||!work||!fileNow()||session!==work)close()
  }
  function close(){
    if(pane.hidden)return
    clearTimeout(refreshTimer)
    for(const m of Object.values(modules))m.destroy()
    for(const k of Object.keys(modules)){delete modules[k];delete views[k]}
    topRow.replaceChildren();body.replaceChildren();bottom.replaceChildren()
    pane.hidden=splitter.hidden=bottom.hidden=true
    kind='';session=null
    document.body.classList.remove('withSources','sourceFocus')
    toggle.setAttribute('aria-expanded','false')
    if(oldSide&&!mobile.matches)setSidebar(true)
  }
  function translate(){
    const title=txt('參考資料','Sources')
    toggle.title=title;toggle.setAttribute('aria-label',title)
    toggle.replaceChildren(icon('side'),el('span','',title))
    splitter.setAttribute('aria-label',txt('調整參考資料大小','Resize source pane'))
    if(!pane.hidden){
      controls()
      for(const m of Object.values(modules))m.translate?.()
      quick()
    }
  }
  function controls(){
    topRow.replaceChildren()
    for(const key of ['video','pdf','pptx']){
      const b=tabs[key]=buttonFor({video:'YouTube',pdf:'PDF',pptx:'PowerPoint'}[key],()=>open(key),'sourceTab '+key)
      b.prepend(key==='video'?el('i','ytMark'):icon('file'))
      b.setAttribute('aria-pressed',String(key===kind))
      topRow.append(b)
    }
    const wide=buttonFor('⛶',()=>{
      document.body.classList.toggle('sourceFocus')
      wide.title=document.body.classList.contains('sourceFocus')?txt('恢復分欄','Restore split'):txt('展開參考資料','Expand source')
    },'sourceWide')
    wide.title=txt('展開參考資料','Expand source')
    const x=buttonFor('×',close,'sourceClose')
    x.title=txt('關閉參考資料','Close sources')
    topRow.append(wide,x)
  }
  function quick(){
    bottom.replaceChildren()
    const control=modules[kind]?.quick?.()
    bottom.hidden=!control
    if(!control)return
    const done=buttonFor(txt('完成','Done'),()=>{
      frame?.contentDocument?.activeElement?.blur()
      document.activeElement?.blur()
    },'sourceDone')
    bottom.append(control,done)
  }
  function open(target='video'){
    if(!enabled())return
    if(pane.hidden){
      Workspace.unpin()
      session=work;oldSide=!document.body.classList.contains('closed')
      setSidebar(false)
      pane.hidden=splitter.hidden=false
      toggle.setAttribute('aria-expanded','true')
      document.body.classList.add('withSources')
      pane.replaceChildren(topRow,body)
    }
    if(kind&&kind!==target)modules[kind]?.hide?.()
    kind=target
    pane.dataset.kind=kind
    controls()
    if(!body.contains(views[kind])){
      views[kind]=el('div','sourceView '+kind)
      body.append(views[kind])
    }
    for(const [k,v] of Object.entries(views))v.hidden=k!==kind
    if(!modules[kind]){
      const init={video:window.MarkbayVideo,pdf:window.MarkbayPdf,pptx:window.MarkbayPowerPoint}[kind]
      modules[kind]=init({view:views[kind],txt,btn:buttonFor,insert,stageSlides,download,progress,quick,
        text:()=>fileNow()?.text||'',editable:canEdit})
    }
    modules[kind].refresh?.();quick();layout()
    return modules[kind]
  }
  function openPDF(file,head=''){
    if(!enabled())return false
    open('pdf')?.loadFile(file,Number(/^page=(\d+)/.exec(head)?.[1])||0)
    return true
  }
  function link(raw,force=false){
    if(!enabled()||!raw)return false
    const video=window.MarkbayVideo.parse(raw)
    if(video&&(force||video.explicit)){
      open('video')?.load(video)
      return true
    }
    if(!/\.pdf(?:[?#]|$)/i.test(raw))return false
    if(/^https:\/\//i.test(raw)){
      open('pdf')?.loadUrl(raw)
      return true
    }
    const hit=resolve(db,active,raw)
    return hit?.file?openPDF(hit.file,hit.head):false
  }
  function stacked(){return desk.clientWidth<655||innerHeight>innerWidth}
  let lastHeight=0,lastWidth=0
  function layout(){
    const vv=window.visualViewport
    const scale=vv?.scale||1
    const h=Math.round(scale===1&&vv?vv.height:innerHeight)
    if(lastWidth!==innerWidth){lastWidth=innerWidth;lastHeight=innerHeight}
    if(!lastHeight||h>lastHeight)lastHeight=h
    const writing=editing&&document.activeElement===frame||!!document.activeElement?.closest('#peer')
    const keyboard=writing&&scale===1&&(innerHeight-h>105||lastHeight-h>140&&matchMedia('(pointer:coarse)').matches)
    document.body.classList.toggle('mbTyping',keyboard)
    document.body.style.setProperty('--visible',h+'px')
    document.body.style.setProperty('--lift',(keyboard?Math.round(vv?.offsetTop||0):0)+'px')
    if(pane.hidden){
      if(keyboard)requestAnimationFrame(()=>document.activeElement?.contentWindow?.keepCaret?.())
      return
    }
    const stack=stacked()
    desk.classList.toggle('stack',stack)
    const percent=stack?portrait:landscape
    desk.style.setProperty('--portion',percent+'%')
    splitter.setAttribute('aria-orientation',stack?'horizontal':'vertical')
    splitter.setAttribute('aria-valuenow',Math.round(percent))
    if(keyboard)requestAnimationFrame(()=>editor()?.keepCaret?.())
  }
  function adjust(value){
    if(stacked())portrait=Math.min(70,Math.max(25,value))
    else landscape=Math.min(68,Math.max(28,value))
    layout()
  }
  splitter.onpointerdown=e=>{splitter.setPointerCapture(e.pointerId);e.preventDefault()}
  splitter.onpointermove=e=>{
    if(!splitter.hasPointerCapture(e.pointerId))return
    const r=desk.getBoundingClientRect()
    adjust(100*(stacked()?(e.clientY-r.top)/r.height:(e.clientX-r.left)/r.width))
  }
  splitter.onkeydown=e=>{
    if(!['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key))return
    e.preventDefault();adjust((stacked()?portrait:landscape)+(['ArrowRight','ArrowDown'].includes(e.key)?3:-3))
  }
  splitter.ondblclick=()=>adjust(stacked()?54:44)
  toggle.onclick=()=>pane.hidden?open():close()
  $('page').addEventListener('click',e=>{
    const a=e.target.closest('a[href]')
    if(a&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&link(a.href,true))e.preventDefault()
  },true)
  window.addEventListener('resize',layout)
  window.addEventListener('orientationchange',()=>{lastHeight=0;setTimeout(layout,300)})
  window.visualViewport?.addEventListener('resize',layout)
  window.visualViewport?.addEventListener('scroll',layout)
  new ResizeObserver(layout).observe(desk)
  bottom.hidden=true;desk.after(bottom)
  translate()
  return {note,leave,openPDF,link,schedule,translate,download,close,reset}
})()
