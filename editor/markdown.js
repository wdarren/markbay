// Keep the user's literal Markdown as the source, including unfinished edits.
// The HTML cache is used for visual editing and older local notebooks.
const src=$('src'), mirror=$('mirror')
// Reuse untouched source blocks when the visual editor changes another section.
let sourceLayout=null
function splitDoc(md){
  const m=/^---[ \t]*\n([\s\S]*?)^(?:---|\.\.\.)[ \t]*(?:\n|$)/m.exec(md)
  if(!m||m.index!==0)return {header:'',yaml:'',body:md}
  return {header:m[0],yaml:m[1],body:md.slice(m[0].length)}
}
function noteText(n){return n.md}
function decodeFile(s){try{return decodeURIComponent(s)}catch{return s}}
const mdRenderer=new marked.Renderer()
mdRenderer.html=({text})=>/^<br\s*\/?>$/i.test(text)?'<br>':esc(text)
const mdOptions={gfm:true,breaks:true,renderer:mdRenderer}
// Resolve Obsidian embeds through the working tree, never via a remote src.
marked.use({extensions:[{
  name:'embed',level:'inline',start:s=>s.indexOf('![['),
  tokenizer(s){const m=/^!\[\[([^\]\n]+)\]\]/.exec(s);if(m)return {type:'embed',raw:m[0],ref:m[1].split('|')[0]}},
  renderer(t){return '<img data-embed="wiki" data-raw="'+esc(t.raw)+'" src="'+esc(t.ref)+'">'}
}]})
// Pasted content is hydrated by the same observer as an opened page.
function hydrate(root){for(const im of root.querySelectorAll('img[data-dest]'))im.removeAttribute('src')}
function renderMD(body){
  const tmp=document.createElement('template'),d=tmp.content
  // Inert markup only. Rebuild all attributes before anything enters the page.
  try{tmp.innerHTML=marked.parse(body,mdOptions)}catch{tmp.innerHTML='<p>'+esc(body)+'</p>'}
  for(const x of [...d.querySelectorAll('*')]){
    const tag=x.localName
    if((tag==='span'||tag==='div')&&x.dataset.mb){
      x.replaceWith(Notation.node(x))
      continue
    }
    if(!/^(h[1-6]|p|br|mark|em|strong|del|ul|ol|li|blockquote|pre|code|hr|a|img|table|tr|th|td|thead|tbody|input)$/.test(tag)){
      x.replaceWith(x.textContent)
      continue
    }
    const attrs=Object.fromEntries([...x.attributes].map(a=>[a.name,a.value]))
    for(const k of Object.keys(attrs))x.removeAttribute(k)
    if(tag==='input'){
      if(attrs.type!=='checkbox'||!x.closest('li')){x.remove();continue}
      x.type='checkbox';x.checked='checked' in attrs;x.contentEditable='false'
      x.setAttribute('aria-label',mbText('完成任務'))
      if(x.nextSibling?.nodeType===3)x.nextSibling.data=x.nextSibling.data.replace(/^ /,'')
    }else if(tag==='a'){
      const href=attrs.href||''
      if(/^(https?:\/\/|mailto:)/i.test(href)){
        x.href=href;x.target='_blank';x.rel='noopener noreferrer'
      }else if(href&&!/^(?:[^/]*:|\/\/)/.test(href)){
        x.dataset.local=href
        if(/\.md(?:#|$)/i.test(href))x.dataset.target=decodeFile(href)
        x.title=decodeFile(href)
      }
    }else if(tag==='img'){
      const ref=attrs.src||'',file=decodeFile(ref).replace(/^\.?\/?assets\//,'')
      const dest=host.imagePath(ref,attrs['data-embed']==='wiki')
      if(!dest){
        const mark=document.createElement('span')
        mark.dataset.missing=attrs['data-raw']||'!['+(attrs.alt||'')+']('+ref+')'
        mark.textContent=mark.dataset.missing
        x.replaceWith(mark)
      }else{
        x.dataset.file=file
        x.dataset.ref=ref
        if(attrs['data-raw'])x.dataset.raw=attrs['data-raw']
        x.alt=attrs.alt||file
        x.dataset.alt=attrs.alt||''
        x.dataset.dest=dest
        x.className='waiting'
      }
    }else if(tag==='code'&&/^language-[\w+-]+$/.test(attrs.class))x.className=attrs.class
    else if(tag==='ol'&&/^\d+$/.test(attrs.start))x.start=Number(attrs.start)
    else if(/^(td|th)$/.test(tag)&&/^(left|center|right)$/.test(attrs.align))x.setAttribute('align',attrs.align)
  }
  // Ignore HTML formatting whitespace between blocks, including cells and lists.
  for(const parent of [d,...d.querySelectorAll('ol,ul,table,thead,tbody,tr,blockquote')]){
    for(const child of [...parent.childNodes])if(child.nodeType===3&&!child.data.trim())child.remove()
  }
  for(const img of [...d.querySelectorAll('img')]){
    const par=img.parentElement
    if(par?.tagName!=='P'||par.children.length!==1||par.textContent.trim())continue
    const fig=document.createElement('figure')
    fig.contentEditable='false'
    const old=[...P.querySelectorAll('img[data-file]')].find(el=>el.dataset.file===img.dataset.file)
    if(old?.closest('figure')?.style.width)fig.style.width=old.closest('figure').style.width
    fig.append(img);par.replaceWith(fig)
  }
  for(const cell of d.querySelectorAll('td,th'))if(!cell.hasChildNodes())cell.append(document.createElement('br'))
  if(!d.childNodes.length||d.lastElementChild?.matches('table,figure,pre,hr,div[data-mb]')){
    const p=document.createElement('p');p.innerHTML='<br>';p.dataset.placeholder='true';d.append(p)
  }
  decorate(d)
  return tmp
}
function visualBlocks(root){
  const inside=x=>[...x.childNodes].map(out).join('')
  const image=im=>im.dataset.raw||'!['+(im.dataset.alt??(im.alt||'')).replace(/([\\[\]])/g,'\\$1')+']('+(im.dataset.ref||'assets/'+linkFile(im.dataset.file))+')'
  function out(x){
    if(x.nodeType===3)return x.data.replace(/\u00a0/g,' ').replace(/([\\*`])/g,'\\$1')
    if(x.nodeType!==1)return ''
    const tag=x.tagName
    if(x.dataset.literal)return x.dataset.literal
    if(x.dataset.wiki)return '[['+x.dataset.wiki+']]'
    if(x.dataset.missing&&x.textContent===x.dataset.missing)return x.dataset.missing
    if(tag==='FIGURE'){
      const im=x.querySelector('img')
      return im?.dataset.file?image(im)+'\n\n':''
    }
    if(tag==='IMG')return x.dataset.file?image(x):''
    if(tag==='PRE'){
      const lang=x.querySelector('code')?.className.replace('language-','')||''
      const fence=x.textContent.includes('```')?'~~~~':'```'
      return fence+lang+'\n'+x.textContent.replace(/\n$/,'')+'\n'+fence+'\n\n'
    }
    if(tag==='CODE'){
      const text=x.textContent
      const fence='`'.repeat(Math.max(0,...(text.match(/`+/g)||[]).map(s=>s.length))+1)
      const pad=/^`|`$|^ .* $/.test(text)&&text.trim()?' ':''
      return fence+pad+text+pad+fence
    }
    if(tag==='TABLE'){
      const rows=[...x.rows],lines=[]
      for(const [i,row] of rows.entries()){
        const cells=[...row.cells]
        lines.push('| '+cells.map(c=>inside(c).trim().replaceAll('|','\\|').replaceAll('\n','<br>')).join(' | ')+' |')
        if(!i)lines.push('| '+cells.map(c=>({left:':---',center:':---:',right:'---:'})[c.align]||'---').join(' | ')+' |')
      }
      return lines.join('\n')+'\n\n'
    }
    let a=inside(x)
    switch(tag){
      case 'H1':case 'H2':case 'H3':case 'H4':case 'H5':case 'H6':return '#'.repeat(+tag[1])+' '+a.trim()+'\n\n'
      case 'BR':return '\n'
      case 'HR':return '---\n\n'
      case 'MARK':return '=='+a+'=='
      case 'STRONG':case 'B':return '**'+a+'**'
      case 'I':case 'EM':return '*'+a+'*'
      case 'DEL':case 'STRIKE':case 'S':return '~~'+a+'~~'
      case 'A':{const href=x.dataset.local||x.getAttribute('href');return href?'['+a+']('+href+')':a}
      case 'BLOCKQUOTE':return '> '+[...x.childNodes].map(child=>out(child).replace(/\n+$/,'')).join('\n').trim().replaceAll('\n','\n> ')+'\n\n'
      case 'INPUT':return x.checked?'[x] ':'[ ] '
      case 'LI':{
        const parent=x.parentElement
        const lead=parent.tagName==='OL'?(parent.start+[...parent.children].indexOf(x))+'. ':'- '
        return lead+a.trim().replaceAll('\n','\n'+' '.repeat(lead.length))+'\n'
      }
      case 'OL':case 'UL':return (x.parentElement?.tagName==='LI'?'\n':'')+a+'\n'
      case 'P':case 'DIV':return a.replace(/\n$/,'')+'\n\n'
      case 'SPAN':
        if(x.style.fontWeight==='bold'||+x.style.fontWeight>=600)a='**'+a+'**'
        if(x.style.fontStyle==='italic')a='*'+a+'*'
        if(x.style.textDecorationLine==='line-through')a='~~'+a+'~~'
        return a
      default:return a
    }
  }
  return [...root.childNodes].map(node=>({
    node,tag:node.tagName||'TEXT',text:out(node).replace(/\n+$/,''),
    continuation:node.dataset?.continuation==='true',
    gap:node.dataset?.gap,
    placeholder:node.dataset?.placeholder==='true'
  }))
}
function rememberBlocks(){
  const body=splitDoc(cur().md||'').body
  try{
    sourceLayout=MarkdownLayout.capture(body,visualBlocks(P),marked.lexer(body))
  }catch{
    // Never silently reformat an unmappable document during visual editing.
    sourceLayout=null
  }
  if(!sourceLayout)toast(mbText('部分區塊無法對應原文，已切換至 Markdown 編輯，保留完整內容。'))
  return !!sourceLayout
}
// Folding changes only HTML presentation. It never rewrites Markdown.
function persistFolds(){
  const n=cur();if(!n)return
  layoutSections()
  save()
}
function saveRich(){
  if(!cur()||!sourceLayout)return
  const n=cur(),head=splitDoc(n.md||'').header
  const body=MarkdownLayout.write(sourceLayout,visualBlocks(P))
  n.md=(head&&body&&!head.endsWith('\n')?head+'\n':head)+body
  layoutSections()
  stats();save()
}
function mode(v){
  const caret=v!==source?EditorCaret.capture():null
  source=v;unpic();setMore(false);$('cellTools').hidden=true
  src.hidden=mirror.hidden=!v;P.hidden=v
  $('code').classList.toggle('sel',v)
  $('code').setAttribute('aria-pressed',String(v))
  $('code').title=v?mbText('切換至圖文編輯'):mbText('Markdown 編輯')
  $('modeName').textContent=v?mbText('Markdown 編輯'):mbText('圖文編輯')
  levelMenu.value='p'
  if(v){
    cur().md=noteText(cur())
    src.value=cur().md
    const first=splitDoc(src.value).header.length
    src.setSelectionRange(first,first)
    readHeadings()
  }else{
    if(!sourceLayout&&!rememberBlocks())return mode(true)
    range=null
    renderNotation()
  }
  renderMeta()
  layoutSections()
  if(caret)EditorCaret.restore(caret)
}
let headings=[],gaps=[],prevProjection=''
function readHeadings(){
  const {header,body}=splitDoc(cur().md)
  let pos=0
  headings=[]
  try{
    for(const tok of marked.lexer(body)){
      const at=body.indexOf(tok.raw,pos)
      if(at<0)continue
      if(tok.type==='heading'){
        const start=header.length+at
        headings.push({start,end:start+tok.raw.trimEnd().length,rank:tok.depth})
      }
      pos=at+tok.raw.length
    }
  }catch{}
}
function layoutSource(hs){
  if(!cur())return
  const full=cur().md||''
  let visible='',pos=0,marks=[]
  gaps=[]
  for(let i=0;i<headings.length;i++){
    const h=hs[i],{start,end,rank}=headings[i]
    if(!h||start<pos)continue
    visible+=full.slice(pos,start);pos=start
    const collapsed=h.hasAttribute('data-collapsed')
    marks.push({h,collapsed,offset:visible.length})
    if(!collapsed)continue
    const stop=headings.slice(i+1).find(t=>t.rank<=rank)?.start??full.length
    visible+=full.slice(start,end)
    if(stop<full.length)visible+='\n'
    const hideFrom=end+Number(stop<full.length)
    if(hideFrom<stop)gaps.push({at:visible.length,len:stop-hideFrom})
    pos=stop
  }
  visible+=full.slice(pos)
  if(src.value!==visible){
    const a=src.selectionStart,b=src.selectionEnd
    src.value=visible;src.setSelectionRange(a,b)
  }
  prevProjection=visible
  // A noninteractive mirror shares textarea typography so wrapped lines align.
  pos=0;mirror.replaceChildren()
  for(const m of marks){
    m.span=document.createElement('span')
    m.span.textContent=visible[m.offset]||'\u200b'
    mirror.append(visible.slice(pos,m.offset),m.span)
    pos=m.offset+1
  }
  mirror.append(visible.slice(pos)+'\u200b')
  src.style.height=Math.max(240,mirror.offsetHeight+32)+'px'
  rails.replaceChildren()
  for(const {span,h,collapsed} of marks){
    const b=btn('arrows',mbText(collapsed?'展開「{0}」':'收合「{0}」',h.textContent.trim()),icon(collapsed?'right':'down'),()=>toggleSection(h))
    b.className='section-toggle'
    b.setAttribute('aria-expanded',String(!collapsed))
    b.setAttribute('aria-label',b.title)
    b.style.top=span.offsetTop+mirror.offsetTop-3+'px'
  }
}
function absoluteOffset(at){
  return at+gaps.reduce((a,g)=>a+(at>g.at||at===g.at&&g.at<prevProjection.length?g.len:0),0)
}
function expandSource(){
  if(!allHeadings().some(h=>h.hasAttribute('data-collapsed')))return
  const a=absoluteOffset(src.selectionStart),b=absoluteOffset(src.selectionEnd)
  foldLevel(0)
  src.setSelectionRange(a,b)
}
src.addEventListener('beforeinput',expandSource)
src.addEventListener('compositionstart',expandSource)
src.oninput=()=>{
  if(gaps.length){
    // Programmatic replacements without beforeinput must not discard hidden text.
    let off=0
    const edited=src.value
    while(off<prevProjection.length&&edited[off]===prevProjection[off])off++
    let end=0
    while(end<Math.min(prevProjection.length,edited.length)-off&&edited.at(-1-end)===prevProjection.at(-1-end))end++
    const full=cur().md
    src.value=full.slice(0,absoluteOffset(off))+edited.slice(off,edited.length-end)+full.slice(absoluteOffset(prevProjection.length-end))
  }
  applySource(src.value)
}
function applySource(value,preview=true){
  ImageActions.clear()
  const n=cur()
  n.md=value
  const tmp=renderMD(splitDoc(value).body)
  hydrate(tmp.content)
  P.replaceChildren(tmp.content)
  sourceLayout=null
  if(!source&&!rememberBlocks())mode(true)
  if(!source&&preview)renderNotation()
  readHeadings()
  layoutSections();renderMeta()
  stats();save()
}
function replaceSource(text,start=src.selectionStart,end=src.selectionEnd,caret){
  src.focus({preventScroll:true})
  src.setSelectionRange(start,end)
  if(!document.execCommand('insertText',false,text)){
    src.setRangeText(text,start,end,'end');applySource(src.value)
  }
  if(caret!==undefined)src.setSelectionRange(caret,caret)
}
// Toolbar inserts belong in the body. Typing and plain paste are unrestricted.
function bodyCursor(){
  expandSource()
  const {header}=splitDoc(src.value)
  if(header&&src.selectionStart<header.length){
    src.setSelectionRange(header.length,header.length)
  }
  if(header&&src.selectionStart===header.length&&!header.endsWith('\n')){
    replaceSource('\n',header.length,header.length)
  }
}
function insertBlock(text){
  bodyCursor()
  const a=src.selectionStart,b=src.selectionEnd
  const pre=a>splitDoc(src.value).header.length&&!src.value.slice(0,a).endsWith('\n\n')?'\n\n':''
  replaceSource(pre+text+'\n\n',a,b)
}
function sourceFormat(k){
  expandSource()
  src.focus({preventScroll:true})
  if(k==='undo'||k==='redo')return document.execCommand(k)
  bodyCursor()
  const a=src.selectionStart,b=src.selectionEnd,sel=src.value.slice(a,b)
  if(k==='highlight'&&sel){
    const around=src.value.slice(Math.max(0,a-2),a)==='=='&&src.value.slice(b,b+2)==='=='
    const inside=sel.length>4&&sel.startsWith('==')&&sel.endsWith('==')
    const value=around?sel:inside?sel.slice(2,-2):'=='+sel+'=='
    const start=around?a-2:a
    replaceSource(value,start,around?b+2:b)
    const inset=around||inside?0:2
    src.setSelectionRange(start+inset,start+value.length-inset)
    return
  }
  const sym={bold:'**',italic:'*',strikeThrough:'~~',highlight:'=='}[k]
  if(sym)return replaceSource(sym+sel+sym,a,b,a+sel.length+sym.length+(sel?sym.length:0))
  const start=src.value.slice(0,a).lastIndexOf('\n')+1
  const lines=src.value.slice(start,b).split('\n')
  const prefix={formatBlock:'> ',insertUnorderedList:'- '}[k]
  replaceSource(lines.map((s,i)=>k==='insertOrderedList'?(i+1)+'. '+s:prefix?prefix+s:(k==='p'?'':'#'.repeat(+k[1])+' ')+s.replace(/^#{1,6}\s+/,'')).join('\n'),start,b)
}
src.addEventListener('selectionchange',()=>{
  const l=src.value.slice(0,src.selectionStart).split('\n').pop().match(/^(#{1,6})\s/)
  levelMenu.value=l?'h'+l[1].length:'p'
})
function sourceImages(files){
  for(const f of files){
    if(!/^image\/(png|jpeg|webp|gif)$/.test(f.type)){toast(mbText('支援 PNG、JPEG、WebP、GIF'));continue}
    const name=imageName(f.type)
    if(!registerFile(name,f))continue
    insertBlock('![](assets/'+linkFile(name)+')')
    revealFile(name)
    pendingNotice=mbText('已儲存至 assets/')+name;save()
  }
}
