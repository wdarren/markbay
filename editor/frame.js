const moreTools=btn('bar',mbText('更多編輯工具'),icon('more'),()=>setMore(!page.classList.contains('moreTools')))
moreTools.id='moreTools';moreTools.setAttribute('aria-label',moreTools.title)
function setMore(open){
  page.classList.toggle('moreTools',open)
  moreTools.setAttribute('aria-expanded',String(open))
}
setMore(false)
const photoBtn=$('bar').querySelector('[data-action="pic"]')
photoBtn.innerHTML=icon('pic')+'<span>'+mbText('圖片')+'</span>'
for(const b of [photoBtn,tableBtn,linkBtn,levelMenu,$('bar').querySelector('[data-action="bold"]'),$('code'),moreTools]){
  b.classList.add('essential')
  if(b.title&&!b.hasAttribute('aria-label'))b.setAttribute('aria-label',b.title)
}
$('bar').querySelectorAll('button').forEach(b=>{
  if(b.title&&!b.getAttribute('aria-label')&&b.id!=='allSections')b.setAttribute('aria-label',b.title)
})
$('bar').insertBefore($('properties'),$('code'))
$('properties').classList.add('essential')
const seen=new WeakSet()
const watcher=new IntersectionObserver(entries=>{
  for(const {target:im,isIntersecting} of entries){
    if(!isIntersecting||!im.isConnected)continue
    watcher.unobserve(im)
    host.load(im.dataset.dest).then(url=>{
      if(!im.isConnected||!url)return
      im.src=url;im.className=''
    }).catch(()=>{im.alt=mbText('圖片暫時無法讀取 · ')+im.dataset.file})
  }
},{root:$('scroll'),rootMargin:'130px'})
function watch(){
  for(const im of P.querySelectorAll('img[data-dest]')){
    if(seen.has(im))continue
    seen.add(im);watcher.observe(im)
  }
}
const monitor=new MutationObserver(watch)
monitor.observe(P,{childList:true,subtree:true})
P.addEventListener('click',e=>{
  const a=e.target.closest('[data-wiki],[data-local]')
  if(a){e.preventDefault();host.jump(a.dataset.wiki?.split('|')[0]||a.dataset.local,!!a.dataset.wiki,e.shiftKey)}
})
document.addEventListener('keydown',e=>{
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'){
    e.preventDefault();host.changes()
  }
})
host.bindLinks(P)
$('quickNew').onclick=host.newNote
$('pics').hidden=true
// Translate toolbar chrome before notes, tags or filenames enter the DOM.
mbText.prepare(host.locale())
window.relabelEditor=()=>{
  mbText.set(host.locale())
  Notation.relabel(P)
  $('code').title=source?mbText('切換至圖文編輯'):mbText('Markdown 編輯')
  $('modeName').textContent=source?mbText('Markdown 編輯'):mbText('圖文編輯')
  P.querySelectorAll('input[type=checkbox]').forEach(x=>x.setAttribute('aria-label',mbText('完成任務')))
  if(cell?.isConnected&&!tablePanel.hidden)displayCell(cell)
  renderMeta();layoutSections();stats()
}
source=host.raw
cur().md=host.md
applySource(cur().md,false)
mode(host.raw)
watch()
window.tabState=()=>({raw:source,caret:EditorCaret.capture(),scroll:$('scroll').scrollTop})
if(host.readOnly){
  P.contentEditable='false'
  for(const el of document.querySelectorAll('#bar,footer,#properties,#meta,#paste'))el.hidden=true
  for(const el of P.querySelectorAll('input,button'))el.disabled=true
  for(const event of ['beforeinput','cut','paste','drop','keydown'])document.addEventListener(event,e=>{
    if(e.type!=='keydown')e.preventDefault()
    e.stopImmediatePropagation()
  },true)
}
if(!host.peer&&!source)P.focus({preventScroll:true})
if(host.anchor){
  const norm=t=>t.trim().toLowerCase().replace(/[\s-]+/g,'-')
  const h=[...P.querySelectorAll('h1,h2,h3,h4,h5,h6')].find(n=>norm(n.textContent)===norm(host.anchor))
  h?.scrollIntoView({block:'start'})
}else if(host.position){
  if(!host.readOnly)EditorCaret.restore(host.position.caret)
  Notation.restore(P,$('scroll'),host.position.scroll,rendering)
}
window.addEventListener('pagehide',()=>{monitor.disconnect();watcher.disconnect()})
