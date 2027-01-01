'use strict'
// Tabs reference the draft object, never a second copy of its Markdown.
const Workspace=(()=>{
  const list=$('noteTabs'),pane=$('peer'),body=$('peerBody'),grip=$('noteGrip'),desk=$('desk')
  const tabs=[]
  let remembered=new WeakMap(),primary=null,other=null,request=null,lastPaint='',ratio=50
  const find=f=>tabs.find(t=>t.file===f)
  function tabFor(file){
    let t=find(file)
    if(!t){
      t=remembered.get(file)||{file,editing:editing&&canEdit(),raw:false}
      remembered.delete(file)
      tabs.push(t)
    }
    return t
  }
  function remember(t,node){
    if(!t)return
    const position=node?.contentWindow?.tabState?.()
    if(position){t.raw=position.raw;t.position=position}
  }
  function save(){
    if(!primary)return
    primary.editing=editing
    if(editing)remember(primary,frame)
    else primary.scroll=$('scroll').scrollTop
  }
  function enter(file){
    save()
    const prev=primary
    primary=file?.kind==='note'?tabFor(file):null
    if(!primary)unpin()
    else if(primary===other){
      unpin()
      if(prev&&tabs.includes(prev)&&prev!==primary)queueMicrotask(()=>beside(prev.file))
    }
    return primary
  }
  function reset(){
    stack=[];future=[];navigationButtons()
    LinkPreview.close();Engines.reset()
    unpin()
    remembered=new WeakMap();tabs.length=0;primary=null;lastPaint='';ratio=50
    list.replaceChildren();$('noteBar').hidden=true
  }
  function sync(){
    // A refresh can replace file objects. A local move keeps their identity.
    let rebind
    for(const t of [...tabs]){
      const f=db.exact.get(t.file.path)
      if(f===t.file)continue
      if(t===other){
        unpin()
        if(f?.kind==='note')rebind=f
      }
      if(f?.kind==='note')t.file=f
      else{
        tabs.splice(tabs.indexOf(t),1)
        if(primary===t)primary=null
      }
    }
    if(other&&(other.path!==other.file.path||other.boundText!==other.file.text||other.writable!==canEdit())){
      rebind=other.file
      unpin()
    }
    if(rebind&&primary)beside(rebind)
    paint()
  }
  function closeTab(t){
    if(working||updating)return
    if(t===other)unpin()
    if(t===primary)save()
    remembered.set(t.file,t)
    const i=tabs.indexOf(t)
    tabs.splice(i,1)
    if(t===primary){
      const next=tabs[i]||tabs.at(-1)
      primary=null
      go(next?.file.path||'','',false)
    }else paint()
    if(change(t.file))toast(mbText('已關閉分頁，草稿仍保留在「變更」。'))
  }
  function paint(){
    $('noteBar').hidden=!tabs.length
    const signature=JSON.stringify([mbText.locale(),...tabs.map(t=>[t.file.path,!!change(t.file),t===primary,t===other])])
    if(signature===lastPaint)return
    lastPaint=signature
    const nodes=document.createDocumentFragment(),names=new Set(),dupes=new Set()
    for(const {file} of tabs){
      if(names.has(title(file)))dupes.add(title(file))
      names.add(title(file))
    }
    let selected
    for(const t of tabs){
      const f=t.file,item=el('div','noteTab'),dirty=!!change(f)
      const label=dupes.has(title(f))?f.path:title(f)
      const open=button(label,e=>{
        if(e.shiftKey)return beside(f)
        if(t!==primary)go(f.path)
      },t===other?'pair':null,'tabLabel')
      open.title=f.path
      if(dirty){
        const dot=el('i','draftDot')
        dot.title=mbText('未提交')
        open.prepend(dot)
        open.setAttribute('aria-label',label+' · '+dot.title)
      }
      if(t===primary){open.setAttribute('aria-current','page');selected=item}
      item.classList.toggle('isCurrent',t===primary)
      item.classList.toggle('isPeer',t===other)
      const close=button('',()=>closeTab(t),'close','tabClose')
      close.title=mbText('關閉分頁　')+f.path
      close.setAttribute('aria-label',close.title)
      item.append(open,close);nodes.append(item)
    }
    list.replaceChildren(nodes)
    $('splitNotes').disabled=!primary
    $('splitNotes').setAttribute('aria-pressed',String(!!other))
    if(other){
      $('peerName').textContent=title(other.file)
      $('peerName').title=other.file.path
    }
    selected?.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  function unpin(){
    request?.abort();request=null
    if(!other)return
    remember(other,body.querySelector('iframe'))
    for(const url of other.urls)URL.revokeObjectURL(url)
    delete other.urls;delete other.boundText
    other=null;body.replaceChildren();$('peerName').textContent=$('peerName').title=''
    pane.hidden=grip.hidden=true;desk.classList.remove('paired','verticalNotes')
    paint()
  }
  function layout(){
    if(!other)return
    const stacked=desk.clientWidth<655||innerHeight>innerWidth
    desk.classList.toggle('verticalNotes',stacked)
    grip.setAttribute('aria-orientation',stacked?'horizontal':'vertical')
    const span=stacked?desk.clientHeight:desk.clientWidth
    const min=Math.min(50,Math.max(25,100*(stacked?162:300)/Math.max(1,span-10)))
    const value=Math.round(Math.max(min,Math.min(100-min,ratio)))
    grip.setAttribute('aria-valuenow',value)
    pane.style.setProperty('--peerSize',(100-value)+'%')
  }
  async function beside(file,anchor=''){
    if(file.kind!=='note'||file.deleted||working||db?.exact.get(file.path)!==file)return
    if(!primary)return go(file.path,anchor)
    if(file===primary.file)return
    if(!$('sourcePane').hidden){
      const box=modal(mbText('開啟雙筆記'))
      box.append(hint(mbText('將關閉參考資料。本機簡報需要重新載入。')))
      addActions(box,action(mbText('取消'),()=>$('panel').close()),action(mbText('開啟雙筆記'),()=>{
        $('panel').close();Sources.close();beside(file,anchor)
      },'primary'))
      return
    }
    if(other?.file===file&&!anchor)return
    unpin()
    const ctrl=request=new AbortController(),signal=ctrl.signal
    const t=other=tabFor(file)
    t.urls=new Set();t.path=file.path;t.writable=canEdit();t.boundText=file.text
    pane.hidden=grip.hidden=false
    desk.classList.remove('stack');desk.classList.add('paired')
    if(mobile.matches)setSidebar(false)
    body.append(hint(mbText('讀取筆記…')))
    layout();paint()
    try{
      await getFile(file,signal)
      if(signal.aborted)return
      t.editing=canEdit();t.boundText=file.text
      const node=editorFrame(file,canEdit()&&t.raw,signal,t.urls,true,anchor)
      body.replaceChildren(node)
    }catch(e){
      if(signal.aborted)return
      unpin();toast(e.message)
    }
  }
  function choose(second){
    if(!work||updating||working)return
    const box=modal(mbText(second?'在另一側開啟':'開啟筆記分頁'))
    const input=el('input','control'),results=el('div','tabResults')
    input.type='search';input.placeholder=mbText('搜尋筆記路徑')
    input.setAttribute('aria-label',input.placeholder)
    const notes=[...new Set([...tabs].reverse().map(t=>t.file).concat(work.notes))]
    function filter(){
      const query=key(input.value.trim())
      results.replaceChildren()
      const hits=notes.filter(f=>f!==primary?.file&&key(f.path).includes(query))
      let start=0
      function more(){
        for(const f of hits.slice(start,start+60))results.append(button(f.path,()=>{
          $('panel').close()
          if(second)beside(f)
          else go(f.path)
        },'note','option'))
        start+=60
        if(start<hits.length)results.append(action(mbText('顯示更多'),e=>{e.currentTarget.remove();more()}))
      }
      more()
      if(!hits.length)results.append(hint(mbText('找不到符合的檔案')))
    }
    input.oninput=filter
    input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)results.querySelector('button')?.click()}
    box.append(input,results);filter();input.focus()
  }
  $('openTab').onclick=()=>choose(false)
  $('splitNotes').onclick=()=>other?unpin():choose(true)
  $('peerName').onclick=()=>choose(true)
  $('swapNotes').onclick=()=>{if(other)go(other.file.path)}
  $('unpinNote').onclick=unpin
  grip.onpointerdown=e=>{if(!e.button)grip.setPointerCapture(e.pointerId)}
  grip.onpointermove=e=>{
    if(!grip.hasPointerCapture(e.pointerId))return
    const r=desk.getBoundingClientRect()
    ratio=100*(desk.classList.contains('verticalNotes')?(e.clientY-r.top)/r.height:(e.clientX-r.left)/r.width)
    ratio=Math.min(75,Math.max(25,ratio));layout()
  }
  grip.ondblclick=()=>{ratio=50;layout()}
  grip.onkeydown=e=>{
    if(!/^Arrow(Left|Right|Up|Down)$/.test(e.key))return
    e.preventDefault()
    ratio=Number(grip.getAttribute('aria-valuenow'))+(/Left|Up/.test(e.key)?-4:4)
    layout()
  }
  new ResizeObserver(layout).observe(desk)
  window.addEventListener('resize',layout)
  function translate(){
    const node=body.querySelector('iframe')
    if(node){node.title=mbText('圖文與 Markdown 編輯器');node.contentWindow.relabelEditor?.()}
    paint()
  }
  return {enter,save,paint,sync,reset,beside,unpin,translate,position:f=>find(f)?.position,
    edited(f){if(other?.file===f)other.boundText=f.text}}
})()
