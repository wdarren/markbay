'use strict'
window.MarkbayPowerPoint=({view,txt,btn,stageSlides,editable,quick})=>{
  let deck,page=0,canvas,zoom=1,job,renderId=0,cropping=false,start,busy=false,whole=false
  const labels=[],urls=[],thumbs=[]
  const label=(node,zh,en,property='textContent')=>{
    labels.push(()=>node[property]=txt(zh,en))
    return node
  }
  const button=(zh,en,fn,cls='soft')=>label(btn('',fn,cls),zh,en)
  const input=el('input'),drop=el('div','pptDrop'),head=el('div','pdfFile'),name=el('strong')
  const choose=button('開啟本機 PPTX','Open local PPTX',()=>input.click(),'stampBtn')
  const swap=button('更換','Change',()=>input.click())
  const hint=label(el('p','sourceHint'),'拖放一份 .pptx，或從裝置選取。上限 50 MB。','Drop one .pptx here or choose it on your device. Up to 50 MB.')
  const privacy=label(el('small'),'簡報只在本機開啟。提交前請確認摘錄內容可分享。','The file stays on this device. Review excerpts before sharing.')
  input.type='file';input.accept='.pptx';input.hidden=true
  drop.append(icon('file'),choose,hint,privacy);head.append(name,swap)

  const controls=el('div','pptControls'),search=el('input'),hits=el('small'),nav=el('div','pdfTools')
  const prev=button('‹','‹',()=>show(page-1)),next=button('›','›',()=>show(page+1))
  const number=el('input'),count=el('span'),minus=button('−','−',()=>scale(-.25))
  const plus=button('＋','＋',()=>scale(.25)),fit=btn('',()=>scale(0),'soft')
  label(prev,'上一頁','Previous slide','title');label(next,'下一頁','Next slide','title')
  label(minus,'縮小','Zoom out','title');label(plus,'放大','Zoom in','title')
  label(fit,'符合視窗','Fit to pane','title')
  label(search,'搜尋投影片文字','Search slides','placeholder')
  label(number,'投影片頁碼','Slide number','ariaLabel')
  search.type='search';search.autocomplete='off';number.type='number';number.min=1;number.inputMode='numeric'
  nav.append(prev,number,count,next,minus,fit,plus)
  const line=el('div','pptSearch')
  line.append(search,hits);controls.append(line,nav)
  const strip=el('div','pptStrip'),area=el('div','pptViewport'),sheet=el('div','pdfSheet')
  const outline=el('div','pdfOutline'),warning=el('small','pptWarning'),message=el('div','srcFeedback')
  const tools=el('div','pptButtons'),modes=el('div','pptModes')
  const single=button('本頁摘錄','This slide',()=>mode(false),'')
  const all=button('整份轉換','Convert deck',()=>mode(true),'')
  const cite=btn('',citation,'stampBtn'),hot=btn('',citation,'stampBtn')
  const text=button('文字','Text',()=>excerpt({text:true,nest:true}))
  const tables=button('表格','Tables',()=>excerpt({tables:true}))
  const notes=button('備忘稿','Speaker notes',()=>excerpt({notes:true,nest:true}))
  const pictures=button('原圖','Pictures',()=>gallery.hidden=!gallery.hidden)
  const screenshot=button('整頁截圖','Full slide snapshot',()=>capture())
  const crop=btn('',()=>cropMode(!cropping),'soft')
  const content=button('插入本頁內容','Insert slide content',()=>excerpt(PptxNotes.full),'stampBtn')
  const gallery=el('div','pptGallery'),summary=el('details','pptSummary'),body=el('div')
  summary.append(label(el('summary'),'檢視文字、表格與備忘稿','Inspect text, tables and notes'),body)
  modes.append(single,all);tools.append(text,tables,pictures,notes,screenshot,crop,cite,content)
  const form=el('div','pptForm'),fields=el('div','pptOptions'),options={}
  function option(key,zh,en){
    const item=el('label'),check=el('input')
    check.type='checkbox';check.checked=!!PptxNotes.full[key]
    item.append(check,label(el('span'),zh,en))
    options[key]=check;fields.append(item)
  }
  option('text','投影片文字','Slide text')
  option('headings','標題轉 H2','Titles as H2')
  option('nest','保留條列階層','Nested lists')
  option('tables','Markdown 表格','Markdown tables')
  option('images','內嵌原圖','Original pictures')
  option('cite','檔名與頁碼','Filename and slide number')
  option('notes','講者備忘稿','Speaker notes')
  option('shot','每頁截圖','Slide snapshots')
  option('hidden','包含隱藏頁','Include hidden slides')
  const dest=el('input','pptName'),row=el('div','pptDestination')
  const insert=button('插入目前筆記','Insert in current note',()=>convert(false))
  const create=button('建立新筆記','Create note',()=>convert(true),'stampBtn')
  label(dest,'同資料夾的新筆記名稱','New note name in this folder','placeholder')
  dest.autocomplete='off'
  const description=el('small','pptInfo'),limitations=el('small','pptWarning')
  row.append(dest,create)
  form.append(fields,description,limitations,insert,row)
  message.setAttribute('role','status')
  area.append(sheet)
  const section=el('div','pptLoaded')
  section.append(head,controls,area,strip,warning,modes,tools,gallery,summary,form)
  view.append(input,drop,section,message)

  function translate(){
    for(const set of labels)set()
    for(const b of [prev,next,minus,plus,fit])b.setAttribute('aria-label',b.title)
    for(const f of [dest,search])f.setAttribute('aria-label',f.placeholder)
    cropMode(false)
    if(!deck)return
    for(const [i,thumb] of thumbs.entries())thumb.title=title(deck.slides[i])
    filter(false);inspector();update()
  }
  const title=s=>(s.title||txt('投影片 ','Slide ')+s.number)+(s.hidden?txt('（隱藏）',' (hidden)'):'')
  function update(){
    if(!deck)return
    const slide=deck.slides[page],locked=busy||!editable()
    number.value=slide.number;number.max=deck.slides.length;count.textContent='/ '+deck.slides.length
    for(const b of [hot,cite]){
      b.textContent=txt('引用第 '+slide.number+' 頁','Cite p. '+slide.number);b.disabled=locked
    }
    text.disabled=locked||!slide.title&&!slide.texts.length
    tables.disabled=locked||!slide.tables.length;notes.disabled=locked||!slide.notes.length
    pictures.disabled=locked||!slide.pictures.length
    screenshot.disabled=crop.disabled=locked||!canvas
    content.disabled=insert.disabled=create.disabled=locked
    warning.textContent=[slide.hidden?txt('隱藏頁','Hidden slide'):'',
      slide.partial?txt('部分物件未顯示，請核對原稿。','Some objects were omitted. Check the original.'):'',
      !editable()?txt('唯讀','Read only'):''].filter(Boolean).join(' · ')
    const selected=deck.slides.filter(s=>!s.hidden||options.hidden.checked)
    const images=selected.reduce((n,s)=>n+(options.images.checked?s.pictures.length:0)+Number(options.shot.checked),0)
    description.textContent=txt('整份簡報共選取 '+selected.length+' 頁、'+images+' 張圖片。新筆記將建立於目前資料夾。',
      selected.length+' slide'+(selected.length===1?'':'s')+', '+images+' image'+(images===1?'':'s')+'. New notes go in this folder.')
    const missing=selected.filter(s=>s.partial)
    const pages=missing.slice(0,12).map(s=>s.number).join(', ')+(missing.length>12?'…':'')
    limitations.textContent=missing.length?txt('部分物件無法完整顯示，請核對原稿第 '+pages+' 頁。','Check the original for missing or simplified objects on slides '+pages+'.'):''
    for(const b of [single,all,swap,search,number,prev,next,minus,fit,plus])b.disabled=busy||b===prev&&page===0||b===next&&page===thumbs.length-1
    for(const b of [dest,...Object.values(options)])b.disabled=busy
    options.headings.disabled=busy||!options.text.checked
    section.setAttribute('aria-busy',String(busy))
  }
  fields.onchange=update
  function mode(value){
    whole=value
    single.setAttribute('aria-pressed',String(!whole));all.setAttribute('aria-pressed',String(whole))
    form.hidden=!whole;tools.hidden=summary.hidden=whole;gallery.hidden=true
    message.textContent='';cropMode(false)
    if(whole)form.scrollIntoView({block:'nearest'})
  }
  function feedback(reason){
    delete message.dataset.running
    message.textContent=({
      size:txt('超出本機讀取限制。請使用較小的 PPTX（50 MB、500 頁以內）。','Local reading limit exceeded. Try a smaller PPTX (50 MB, 500 slides max).'),
      browser:txt('請使用支援原生解壓縮的新版瀏覽器。','Use a newer browser with native raw DEFLATE support.'),
      path:txt('名稱無效或已被使用，請檢查筆記名稱及 assets 資料夾。','Name invalid or taken. Check the note name and assets folder.'),
      count:Attachments.reason('count'),total:Attachments.reason('total'),single:Attachments.reason('single'),
      capacity:txt('單次最多 500 項變更。','Up to 500 changes per commit.'),
      length:txt('筆記過長，請改用逐頁摘錄。','Note too long. Insert individual slides instead.'),
      empty:txt('沒有可插入的內容，請調整選項。','Nothing to insert. Change the selection.'),
      busy:txt('編輯器忙碌或筆記已變更，請重試。','Editor busy or note changed. Try again.'),
      render:txt('此頁無法產生預覽，仍可摘錄文字。','Preview unavailable. You can still extract text.'),
      format:txt('請選擇一份可讀取且未加密的 .pptx 簡報。','Choose one readable, unencrypted .pptx file.')
    })[reason]||txt('轉換失敗，請重試。','Conversion failed. Try again.')
    message.scrollIntoView({block:'nearest'})
  }
  async function stage(build,newName){
    if(!deck||!editable()||busy)return
    const token=job,at=page,source=deck
    const valid=()=>token===job&&deck===source&&page===at&&!view.hidden
    busy=true;cropMode(false);update();message.textContent=''
    try{
      const blocks=await build(token.signal)
      if(valid())await stageSlides(blocks,newName,valid)
    }catch(e){if(valid())feedback(e.message)}
    finally{if(token===job){busy=false;update();if(message.dataset.running){message.textContent='';delete message.dataset.running}}}
  }
  function citation(){stage(()=>[PptxNotes.cite(deck,deck.slides[page])])}
  function excerpt(flags){
    stage(signal=>PptxNotes.convert(deck,[deck.slides[page]],{...flags,cite:true},txt,signal))
  }
  function capture(rect){
    if(!canvas)return
    stage(async()=>[await Attachments.prepare(await PptxCanvas.capture(canvas,rect)),PptxNotes.cite(deck,deck.slides[page])])
  }
  function convert(createNote){
    const flags=Object.fromEntries(Object.entries(options).map(([k,v])=>[k,v.checked]))
    const selected=deck.slides.filter(s=>!s.hidden||flags.hidden)
    stage(signal=>PptxNotes.convert(deck,selected,flags,txt,signal,(i,n)=>{
      if(signal.aborted)return
      message.dataset.running='yes'
      message.textContent=txt('轉換中 ','Converting ')+i+' / '+n
    }),createNote?dest.value:undefined)
  }
  function clearGallery(){
    gallery.replaceChildren();gallery.hidden=true
    for(const url of urls)URL.revokeObjectURL(url)
    urls.length=0
  }
  function inspector(){
    clearGallery()
    const slide=deck.slides[page],ref=PptxNotes.cite(deck,slide)
    for(const [i,blob] of slide.pictures.entries()){
      const image=el('img'),url=URL.createObjectURL(blob)
      urls.push(url);image.src=url;image.alt='';image.loading='lazy'
      const item=btn(txt('插入原圖 ','Insert original ')+(i+1),()=>stage(()=>[blob,ref]),'soft')
      item.prepend(image);gallery.append(item)
    }
    body.replaceChildren()
    if(slide.title)body.append(el('strong','',slide.title))
    for(const ps of slide.texts)body.append(el('p','',ps.map(p=>p.text).join('\n')))
    for(const t of slide.tables){
      const table=el('table')
      for(const r of t.rows){
        const tr=table.insertRow()
        for(const c of r.cells)tr.insertCell().textContent=c.paragraphs.map(p=>p.text).join('\n')
      }
      body.append(table)
    }
    if(slide.notes.length)body.append(el('strong','',txt('講者備忘稿','Speaker notes')),el('p','',slide.notes.map(p=>p.text).join('\n')))
    summary.open=false
  }
  function scale(change){
    if(!deck)return
    if(change!==undefined)zoom=change?Math.max(.5,Math.min(3,zoom+change)):1
    const ratio=deck.width/deck.height
    const w=Math.max(1,Math.min(area.clientWidth-16,(area.clientHeight-16)*ratio))
    sheet.style.width=w*zoom+'px';sheet.style.height=w*zoom/ratio+'px'
    sheet.classList.toggle('enlarged',w*zoom/ratio>area.clientHeight)
    fit.textContent=Math.round(zoom*100)+'%'
    cropMode(false)
  }
  const observer=new ResizeObserver(()=>scale())
  observer.observe(area)
  function cropMode(value){
    cropping=value;start=null;outline.remove()
    sheet.classList.toggle('cropping',value)
    crop.setAttribute('aria-pressed',String(value))
    crop.textContent=value?txt('取消框選','Cancel crop'):txt('框選截圖','Crop')
  }
  function point(e){
    const r=sheet.getBoundingClientRect()
    const clamp=v=>Math.min(1,Math.max(0,v))
    return {x:clamp((e.clientX-r.x)/r.width),y:clamp((e.clientY-r.y)/r.height)}
  }
  function box(e){
    const end=point(e)
    return {x:Math.min(start.x,end.x),y:Math.min(start.y,end.y),w:Math.abs(start.x-end.x),h:Math.abs(start.y-end.y)}
  }
  sheet.onpointerdown=e=>{
    if(!cropping||!canvas||!e.isPrimary)return
    e.preventDefault();sheet.setPointerCapture(e.pointerId);start=point(e)
    outline.removeAttribute('style');sheet.append(outline)
  }
  sheet.onpointermove=e=>{
    if(!start||!e.isPrimary)return
    const {x,y,w,h}=box(e)
    Object.assign(outline.style,{left:x*100+'%',top:y*100+'%',width:w*100+'%',height:h*100+'%'})
  }
  sheet.onpointercancel=()=>cropMode(false)
  sheet.onpointerup=e=>{
    if(!start||!e.isPrimary)return
    const rect=box(e);cropMode(false)
    if(sheet.clientWidth*rect.w>=4&&sheet.clientHeight*rect.h>=4)capture(rect)
  }
  async function show(index){
    if(busy||!deck)return
    page=Math.max(0,Math.min(thumbs.length-1,Math.trunc(index)))
    const id=++renderId,slide=deck.slides[page]
    canvas=null;sheet.replaceChildren();area.scrollTop=area.scrollLeft=0
    message.textContent='';scale();inspector();update()
    for(const [i,item] of thumbs.entries())item.setAttribute('aria-pressed',String(i===page))
    thumbs[page].scrollIntoView({inline:'nearest',block:'nearest'})
    try{
      const result=await PptxCanvas.paint(deck,slide,1800,job.signal)
      if(id!==renderId)return
      canvas=result;canvas.setAttribute('aria-label',title(slide));sheet.append(canvas);update()
    }catch{if(id===renderId)feedback('render')}
  }
  function filter(jump){
    if(!deck)return
    const q=search.value.trim().toLowerCase()
    let first=-1,matches=0
    for(const [i,item] of thumbs.entries()){
      item.hidden=!!q&&!PptxNotes.searchText(deck.slides[i]).includes(q)
      if(!item.hidden){matches++;if(first<0)first=i}
    }
    hits.textContent=q?txt(matches+' 頁',matches+' found'):''
    if(jump&&q&&first>=0)show(first)
  }
  search.oninput=()=>filter(true)
  search.onkeydown=e=>{
    if(e.key!=='Enter')return
    for(let k=1;k<=thumbs.length;k++){
      const i=(page+k)%thumbs.length
      if(!thumbs[i].hidden){show(i);break}
    }
  }
  number.onchange=()=>show(Number(number.value)-1)
  number.onkeydown=e=>{if(e.key==='Enter')number.blur()}
  const visible=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      if(!isIntersecting||!target.isConnected||!deck)continue
      visible.unobserve(target)
      const slide=deck.slides[Number(target.dataset.slide)]
      PptxCanvas.paint(deck,slide,164,job.signal).then(c=>{
        if(target.isConnected)target.prepend(c)
      }).catch(()=>{})
    }
  },{root:strip,rootMargin:'80px'})
  function clear(){
    job?.abort();renderId++;job=null;deck=canvas=null;busy=false;page=0;zoom=1
    visible.disconnect();thumbs.length=0;clearGallery();strip.replaceChildren();sheet.replaceChildren();body.replaceChildren()
    name.textContent=name.title=dest.value=search.value=message.textContent=hits.textContent=''
    delete message.dataset.running
    drop.hidden=false;section.hidden=true;mode(false)
    for(const [key,box] of Object.entries(options))box.checked=!!PptxNotes.full[key]
  }
  async function open(files){
    if(files.length!==1||!/\.pptx$/i.test(files[0].name))return feedback('format')
    clear();quick()
    const token=job=new AbortController()
    message.textContent=txt('正在本機讀取簡報…','Reading presentation locally…')
    try{
      const parsed=await Pptx.open(files[0],token.signal)
      if(token!==job)return
      deck=parsed;drop.hidden=true;section.hidden=false
      name.textContent=name.title=deck.name
      dest.value=deck.name.replace(/\.pptx$/i,'').replace(/[\\/:*?"<>|#\[\]%\u0000-\u001f]/g,'-').replace(/^\.+/,'').trim().slice(0,80)
      for(const [i,slide] of deck.slides.entries()){
        const item=btn(String(i+1),()=>show(i),'pptThumb')
        item.title=title(slide);item.dataset.slide=i;item.classList.toggle('isHidden',slide.hidden)
        thumbs.push(item);strip.append(item);visible.observe(item)
      }
      show(0);quick()
    }catch(e){if(token===job){clear();feedback(['size','browser'].includes(e.message)?e.message:'format')}}
  }
  input.onchange=()=>{const files=[...input.files];input.value='';if(files.length)open(files)}
  view.ondragover=e=>{e.preventDefault();drop.classList.add('over')}
  view.ondragleave=()=>drop.classList.remove('over')
  view.ondrop=e=>{e.preventDefault();drop.classList.remove('over');if(!busy)open([...e.dataTransfer.files])}
  clear();translate()
  return {translate,quick:()=>deck?hot:null,hide:()=>cropMode(false),destroy(){observer.disconnect();clear()}}
}
