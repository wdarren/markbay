// The folding controls live outside the editable document, so editing
// never adds buttons to the Markdown. Only the collapsed flag belongs to the note.
const levelMenu=$('level'),foldAll=$('allSections'),rails=$('arrows')
const isHeading=el=>!!el&&/^H[1-6]$/.test(el.tagName)
function allHeadings(){return Array.from(P.children).filter(isHeading)}
function directBlock(node){
  while(node&&node.parentNode!==P)node=node.parentNode
  return node?.nodeType===1?node:null
}
function selectionStyle(){
  const s=getSelection()
  if(!s.rangeCount||!P.contains(s.anchorNode))return
  const h=directBlock(s.anchorNode)
  levelMenu.value=isHeading(h)?h.localName:'p'
}
function setLevel(value){
  if(source)return sourceFormat(value)
  restore()
  const h=directBlock(getSelection().anchorNode)
  if(h?.matches('figure,table')||getSelection().anchorNode?.parentElement?.closest('figcaption')){
    selectionStyle()
    toast(mbText('請先選取內文段落'))
    return
  }
  if(h?.hasAttribute('data-collapsed')){h.removeAttribute('data-collapsed');layoutSections()}
  document.execCommand('formatBlock',false,value)
  change()
  selectionStyle()
}
levelMenu.onchange=()=>setLevel(levelMenu.value)
document.addEventListener('selectionchange',selectionStyle)

function toggleSection(h,closed){
  if(!h||!P.contains(h))return
  const col=closed===undefined?!h.hasAttribute('data-collapsed'):closed
  h.toggleAttribute('data-collapsed',col)
  unpic()
  if(col&&!source)parkAt(h)
  persistFolds()
}
function parkAt(h){
  // Never leave a stale insertion point in hidden text.
  range=document.createRange()
  range.selectNodeContents(h)
  range.collapse(false)
  const s=getSelection()
  if(P.contains(s.anchorNode)){s.removeAllRanges();s.addRange(range)}
}
function foldLevel(level){
  const hs=allHeadings()
  if(level>0&&!hs.some(h=>h.tagName==='H'+level))return toast(mbText('這篇筆記沒有 H{0} 標題',level))
  for(const h of hs)h.toggleAttribute('data-collapsed',level===-1||h.tagName==='H'+level)
  const first=hs.find(h=>h.hasAttribute('data-collapsed'))
  if(first&&!source)parkAt(first)
  unpic()
  persistFolds()
}
foldAll.onclick=()=>foldLevel(allHeadings().some(h=>h.hasAttribute('data-collapsed'))?0:-1)
let foldMenu=btn('bar',mbText('依標題層級收合'),icon('down'),e=>{
  const m=$('menu')
  m.replaceChildren()
  for(const [level,text] of [[1,mbText('收合 H1 · 第一級標題')],[2,mbText('收合 H2 · 第二級標題')],[3,mbText('收合 H3 · 第三級標題')],[-1,mbText('收合全部標題')],[0,mbText('展開全部標題')]]){
    btn('menu',text,text,()=>{m.hidden=true;foldLevel(level)})
  }
  const box=e.currentTarget.getBoundingClientRect()
  m.hidden=false
  m.style.left=Math.max(4,Math.min(innerWidth-m.offsetWidth-6,box.right-m.offsetWidth))+'px'
  m.style.top=box.bottom+5+'px'
})
foldMenu.id='foldMenu'
foldMenu.setAttribute('aria-label',foldMenu.title)
foldAll.after(foldMenu)
function expandFor(node){
  let block=directBlock(node)
  if(!block?.hasAttribute('data-fold-hidden'))return
  let level=7
  for(let prev=block.previousElementSibling;prev;prev=prev.previousElementSibling){
    if(isHeading(prev)&&Number(prev.tagName[1])<level){
      level=Number(prev.tagName[1])
      prev.removeAttribute('data-collapsed')
    }
  }
  persistFolds()
}
function layoutSections(){
  const hs=allHeadings()
  const partiallyFolded=hs.some(h=>h.hasAttribute('data-collapsed'))
  const label=partiallyFolded?mbText('展開全部標題'):mbText('收合全部標題')
  foldAll.disabled=!hs.length
  if($('readFold')){$('readFold').disabled=!hs.length;$('readFold').textContent=partiallyFolded?mbText('展開全部'):mbText('收合全部')}
  foldAll.title=label
  foldAll.setAttribute('aria-label',label)
  foldAll.setAttribute('aria-pressed',String(partiallyFolded))
  foldAll.lastElementChild.textContent=partiallyFolded?mbText('展開全部'):mbText('收合全部')
  foldAll.firstElementChild.style.transform=partiallyFolded?'rotate(180deg)':''
  // Hide through the next heading of equal or higher rank. Descendant
  // headings remember their own state while the parent is collapsed.
  if(source)return layoutSource(hs)
  let depth=0,idx=0
  const blocks=P.children
  for(const el of blocks){
    let rank=isHeading(el)?Number(el.tagName[1]):0
    if(rank&&rank<=depth)depth=0
    el.toggleAttribute('data-fold-hidden',!!depth)
    if(!rank){el.removeAttribute('data-collapsed');continue}
    const h=hs[idx++]
    const collapsed=!!h?.hasAttribute('data-collapsed')
    if(!depth&&collapsed)depth=rank
  }
  let visible=0
  for(const [i,el] of hs.entries()){
    const h=hs[i]
    if(!h||el.hasAttribute('data-fold-hidden'))continue
    const collapsed=h.hasAttribute('data-collapsed')
    let b=rails.children[visible++]
    if(!b){
      b=document.createElement('button')
      b.className='section-toggle'
      b.onmousedown=e=>e.preventDefault()
      rails.appendChild(b)
    }
    const key=String(!collapsed)
    if(b.getAttribute('aria-expanded')!==key){
      b.setAttribute('aria-expanded',key)
      b.innerHTML=icon(collapsed?'right':'down')
    }
    b.title=mbText(collapsed?'展開「{0}」':'收合「{0}」',h.textContent.trim()||mbText('標題'))
    b.setAttribute('aria-label',b.title)
    b.onclick=()=>toggleSection(h)
    const box=el.getBoundingClientRect()
    const rowHeight=parseFloat(getComputedStyle(el).lineHeight)
    b.style.top=Math.round(box.top-$('sheet').getBoundingClientRect().top+(rowHeight-27)/2)+'px'
  }
  while(rails.children.length>visible)rails.lastChild.remove()
}
const sectionSize=new ResizeObserver(()=>layoutSections())
sectionSize.observe($('sheet'))
P.addEventListener('load',layoutSections,true)
P.addEventListener('beforeinput',e=>{
  if(e.isComposing)return
  const s=getSelection(),h=directBlock(s.anchorNode)
  // Expand before editing a folded heading, particularly before Enter/Delete.
  if(h?.hasAttribute('data-collapsed')){
    h.removeAttribute('data-collapsed')
    layoutSections()
  }
  if(e.inputType!=='insertText'||e.data!==' '||!s.isCollapsed)return
  if(h&&!h.matches('p,div'))return
  if(!h&&s.anchorNode?.parentNode!==P)return
  const prefix=(h||s.anchorNode).textContent
  if(!/^#{1,6}$/.test(prefix)||s.anchorOffset!==prefix.length)return
  e.preventDefault()
  const selected=document.createRange()
  selected.selectNodeContents(h||s.anchorNode)
  s.removeAllRanges();s.addRange(selected)
  document.execCommand('delete')
  document.execCommand('formatBlock',false,'h'+prefix.length)
  change()
})
// Text pasted from Markdown becomes ordinary editable sections.
function pasteText(text){
  const a=getSelection().anchorNode
  if((a?.nodeType===1?a:a?.parentElement)?.closest('figcaption')){
    document.execCommand('insertText',false,text.replace(/[\\r\\n]+/g,' '))
    decorate(P,true);change()
    return
  }
  const doc=splitDoc(text.replace(/\r\n?/g,'\n'))
  if(doc.header&&!P.textContent.trim()&&!P.querySelector('img,table,hr')&&!splitDoc(cur().md||'').header){
    applySource(doc.header+doc.body)
    range=null
    return
  }
  if(/^(#{1,6}\s+|\|.*\|)|\[\[[^\n\]]+\]\]/m.test(text)&&!getSelection().anchorNode?.parentElement?.closest('figcaption,td,th')){
    let tmp=renderMD(text)
    hydrate(tmp.content)
    document.execCommand('insertHTML',false,tmp.innerHTML)
  }else document.execCommand('insertText',false,text)
  decorate(P,true)
  change()
}
