'use strict'
window.MarkbayPdf=({view,txt,btn,insert,download,progress,quick,editable})=>{
  const chooser=el('div','pdfChooser'),local=el('input'),path=el('select'),url=el('input'),form=el('form','urlBar')
  const message=el('div','srcFeedback'),header=el('div','pdfFile'),name=el('strong'),actions=el('div','pdfActions')
  const area=el('div','pdfScroll'),sheet=el('div','pdfSheet'),tools=el('div','pdfTools')
  const choose=btn('',()=>local.click(),'soft'),open=btn('',null,'soft'),swap=btn('',()=>chooser.hidden=!chooser.hidden,'soft')
  const attach=btn('',stage,'soft'),previous=btn('‹',()=>render(page-1)),next=btn('›',()=>render(page+1))
  const field=el('input'),count=el('span'),minus=btn('−',()=>zoomBy(-.25)),plus=btn('＋',()=>zoomBy(.25)),fit=btn('',()=>zoomBy(0))
  const cite=btn('',()=>citeNow(),'stampBtn'),hot=btn('',()=>citeNow(),'stampBtn')
  const quote=btn('',extract,'soft'),shot=btn('',()=>cropMode(!cropping),'soft')
  local.type='file';local.accept='.pdf,application/pdf';local.hidden=true
  field.type='number';field.min='1';field.inputMode='numeric';url.type='url';url.required=true;open.type='submit'
  form.append(url,open);chooser.append(path,choose,local,form)
  header.append(name,attach,swap);tools.append(previous,field,count,next,minus,fit,plus)
  actions.append(quote,shot,cite);area.append(sheet)
  view.append(chooser,header,tools,message,area,actions)
  let info,doc,loader,engine,canvas,layer,task,seq=0,job=0,page=1,zoom=1,controller,resizeTimer,selection='',cropping=false,start,outline
  const setReady=value=>{for(const box of [header,tools,area,actions])box.hidden=!value}
  function translate(){
    choose.textContent=txt('開啟本機 PDF','Open local PDF')
    path.setAttribute('aria-label',txt('選擇庫內 PDF','Choose PDF from repository'))
    url.placeholder=txt('貼上 HTTPS PDF 網址','Paste an HTTPS PDF URL')
    url.setAttribute('aria-label',url.placeholder);open.textContent=txt('開啟','Open')
    swap.textContent=txt('更換','Change');attach.textContent=txt('加入附件','Attach')
    field.setAttribute('aria-label',txt('頁碼','Page'))
    previous.title=txt('上一頁','Previous page');next.title=txt('下一頁','Next page')
    minus.title=txt('縮小','Zoom out');plus.title=txt('放大','Zoom in');fit.title=txt('符合寬度','Fit width')
    quote.textContent=txt('摘錄文字','Quote text')
    cropMode(false);refresh();update()
  }
  function refresh(){
    const docs=files.filter(f=>/\.pdf$/i.test(f.path)&&f.kind==='file')
    const options=docs.map(f=>new Option(f.path,f.path))
    path.replaceChildren(new Option(txt('選擇庫內 PDF','Choose a repository PDF')+' ('+docs.length+')',''),...options)
    path.disabled=!docs.length
  }
  function update(){
    if(!doc)return
    field.max=String(doc.numPages);field.value=String(page)
    count.textContent='/ '+doc.numPages
    previous.disabled=page===1;next.disabled=page===doc.numPages
    fit.textContent=Math.round(zoom*100)+'%'
    for(const b of [cite,hot]){
      b.textContent=txt('＋ 引用第 '+page+' 頁','＋ Cite p. '+page)
      b.disabled=!editable()||!canvas
    }
    quote.disabled=shot.disabled=!canvas||!editable()
    attach.hidden=!info.local||!editable()
  }
  function stop(){
    job++;controller?.abort()
    task?.cancel();layer?.cancel();loader?.destroy()?.catch(()=>{})
    clearTimeout(resizeTimer)
    loader=task=doc=layer=canvas=info=null
    selection='';sheet.replaceChildren();cropMode(false)
    setReady(false);quick()
  }
  function stage(){
    if(!info?.local||!doc||working||!editable())return
    const blob=info.local
    if(blob.size>6200000)return toast(txt('暫存 PDF 上限為 6.2 MB，仍可在本機閱讀。','PDF exceeds the 6.2 MB attachment limit. Local reading is available.'))
    try{
      const base=blob.name.replace(/\.pdf$/i,'').replace(/[\\:*?"<>|#\[\]\u0000-\u001f]/g,'-').replace(/^\.+/,'').trim().slice(0,80)||'document'
      const dir=join(dirname(active),'assets')
      let i=1,target=join(dir,base+'.pdf')
      while(work.taken(target))target=join(dir,base+'-'+(++i)+'.pdf')
      const f=work.create(target,'file',blob)
      sync();info.local=null;info.file=f;info.name=basename(f.path);info.key=f.path
      name.textContent=info.name;update();refresh();progress('pdf:'+info.key,page)
      message.textContent=txt('已加入待提交的附件。','Attachment staged for review.')
    }catch(e){toast(e.message)}
  }
  function destination(){
    if(info.remote)return info.remote+'#page='+page
    if(info.file&&db.exact.get(info.file.path)===info.file)
      return FolioModel.escapePath(FolioModel.relative(active,info.file.path))+'#page='+page
    return ''
  }
  function citation(){
    const label=info.name.replace(/[\[\]\r\n\\]/g,' ')+' · p. '+page
    const to=destination()
    return to?'['+label+']('+to+')':label
  }
  function citeNow(){
    if(canvas)insert(citation())
  }
  function selected(){
    const s=getSelection()
    if(!cropping&&s?.rangeCount&&sheet.contains(s.anchorNode)&&sheet.contains(s.focusNode)){
      selection=s.toString().trim().slice(0,25000)
    }
  }
  document.addEventListener('selectionchange',selected)
  function extract(){
    selected()
    if(!selection)return toast(txt('請先在 PDF 反白文字。掃描頁可使用框選截圖。','Select PDF text first. Use a crop for scanned pages.'))
    const safe=selection.replace(/([\\`*_[\]<>])/g,'\\$1').replace(/\r?\n/g,'\n> ')
    insert('> '+safe+'\n\n'+citation(),true)
  }
  function cropMode(v){
    cropping=v;start=null;outline?.remove()
    sheet.classList.toggle('cropping',v)
    shot.setAttribute('aria-pressed',String(v))
    shot.textContent=v?txt('取消框選','Cancel crop'):txt('框選截圖','Crop')
  }
  const point=e=>{
    const b=sheet.getBoundingClientRect()
    return {x:Math.max(0,Math.min(b.width,e.clientX-b.left)),y:Math.max(0,Math.min(b.height,e.clientY-b.top))}
  }
  function box(e){
    const to=point(e)
    return {x:Math.min(start.x,to.x),y:Math.min(start.y,to.y),w:Math.abs(start.x-to.x),h:Math.abs(start.y-to.y)}
  }
  sheet.onpointerdown=e=>{
    if(!cropping||!canvas||!e.isPrimary)return
    e.preventDefault();start=point(e);sheet.setPointerCapture(e.pointerId)
    outline=el('div','pdfOutline');sheet.append(outline)
  }
  sheet.onpointermove=e=>{
    if(!start||!e.isPrimary)return
    const {x,y,w,h}=box(e)
    Object.assign(outline.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'})
  }
  sheet.onpointercancel=()=>cropMode(false)
  sheet.onpointerup=e=>{
    if(!start||!e.isPrimary||!canvas)return
    const {x,y,w,h}=box(e);cropMode(false)
    if(w<5||h<5)return
    const scale=canvas.width/sheet.getBoundingClientRect().width,crop=el('canvas')
    crop.width=Math.round(w*scale);crop.height=Math.round(h*scale)
    crop.getContext('2d').drawImage(canvas,x*scale,y*scale,w*scale,h*scale,0,0,crop.width,crop.height)
    const now=job,ref=citation()
    crop.toBlob(blob=>{if(now===job&&blob)insert(ref,true,blob)},'image/png')
  }
  async function render(number){
    if(!doc||!Number.isInteger(number))return
    const token=++job
    page=Math.max(1,Math.min(doc.numPages,number));progress('pdf:'+info.key,page)
    task?.cancel();layer?.cancel();selection='';cropMode(false)
    canvas=null;update();sheet.replaceChildren()
    try{
      const p=await doc.getPage(page)
      if(token!==job)return
      const normal=p.getViewport({scale:1}),width=Math.max(area.clientWidth-28,180)
      const scale=width*zoom/normal.width,viewport=p.getViewport({scale})
      const ratio=Math.min(2,Math.sqrt(9500000/(viewport.width*viewport.height)),8192/Math.max(viewport.width,viewport.height))
      const c=el('canvas'),text=el('div','textLayer')
      c.width=Math.floor(viewport.width*ratio);c.height=Math.floor(viewport.height*ratio)
      sheet.style.width=viewport.width+'px';sheet.style.height=viewport.height+'px'
      sheet.style.setProperty('--total-scale-factor',scale)
      sheet.replaceChildren(c,text);area.scrollTop=area.scrollLeft=0
      task=p.render({canvasContext:c.getContext('2d'),viewport,transform:[ratio,0,0,ratio,0,0]})
      await task.promise
      if(token!==job)return
      canvas=c;update()
      layer=new engine.TextLayer({textContentSource:p.streamTextContent(),container:text,viewport})
      await layer.render()
    }catch(e){
      if(token===job)message.textContent=canvas?txt('此頁無法選字，可使用框選截圖。','Text unavailable. Use Crop.'):txt('無法顯示此頁。','Could not render page.')
    }
  }
  function zoomBy(delta){zoom=delta?Math.min(3,Math.max(.5,zoom+delta)):1;render(page)}
  field.onchange=()=>render(Number(field.value)||1)
  field.onkeydown=e=>{if(e.key==='Enter')field.blur()}
  async function load(item,want=0){
    if(doc&&item.key===info.key&&(!item.local||item.local===info.local)){chooser.hidden=true;if(want)render(want);return}
    const serial=++seq
    stop();controller=new AbortController();info=item;zoom=1
    chooser.hidden=true;message.textContent=txt('正在載入 PDF…','Loading PDF…')
    try{
      const signal=controller.signal
      if(item.file?.size>13000000||item.local?.size>26000000)throw Error('size')
      const file=item.local||(item.file?await getFile(item.file,signal):await download(item.remote,'pdf',signal))
      if(serial!==seq)return
      if(!file?.size||file.size>26000000||!(await file.slice(0,5).text()).startsWith('%PDF-'))throw Error('pdf')
      const data=await file.arrayBuffer()
      engine=await import('/vendor/pdf.js')
      if(serial!==seq)return
      engine.GlobalWorkerOptions.workerSrc='/vendor/pdf.worker.js'
      loader=engine.getDocument({data:new Uint8Array(data),cMapUrl:new URL('/vendor/cmaps/',location.href).href,cMapPacked:true,isEvalSupported:false,useWasm:false,useSystemFonts:true,enableXfa:false,maxImageSize:24000000})
      const pdf=await loader.promise
      if(serial!==seq)return
      doc=pdf;name.textContent=item.name;name.title=item.name
      message.textContent=item.local?txt('僅本機閱讀。加入附件前，引用只含檔名和頁碼。','Local only. Attach before citing to include a file link.'):''
      setReady(true);quick()
      await render(want||progress('pdf:'+item.key)||1)
    }catch(e){
      if(serial!==seq)return
      chooser.hidden=false
      message.textContent=e.message==='size'?txt('超出大小限制。庫內 13 MB，本機 26 MB。','Size limit exceeded. Repository 13 MB, local 26 MB.'):
        txt('無法讀取 PDF。請確認檔案未加密，或下載後從本機開啟。','Cannot read PDF. Check encryption or download and open it locally.')
      if(item.remote)message.append(link(txt('原始網址 ↗','Open original ↗'),item.remote))
    }
  }
  function loadFile(file,n){return load({file,name:basename(file.path),key:file.path},n)}
  function loadUrl(raw){
    try{
      const u=new URL(raw)
      if(u.protocol!=='https:'||u.username||u.password)throw Error()
      const want=Number(/^#page=(\d+)/.exec(u.hash)?.[1])||0
      u.hash=''
      const remote=u.href.replaceAll('(','%28').replaceAll(')','%29')
      load({remote,name:decodeURIComponent(basename(u.pathname))||'PDF',key:remote},want)
    }catch{toast(txt('請輸入 HTTPS 網址','Enter an HTTPS URL'))}
  }
  form.onsubmit=e=>{e.preventDefault();loadUrl(url.value)}
  local.onchange=()=>{
    const f=local.files[0];if(f)load({local:f,name:f.name,key:[f.name,f.size,f.lastModified].join('/')})
    local.value=''
  }
  path.onchange=()=>{if(path.value)loadFile(db.exact.get(path.value))}
  let lastWidth=0
  const observer=new ResizeObserver(()=>{
    const width=area.clientWidth
    if(!doc||!width||width===lastWidth)return
    lastWidth=width;clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>render(page),160)
  })
  observer.observe(area);setReady(false);translate()
  return {translate,refresh,loadFile,loadUrl,quick:()=>doc?hot:null,destroy(){seq++;observer.disconnect();document.removeEventListener('selectionchange',selected);stop()}}
}
