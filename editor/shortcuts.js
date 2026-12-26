// The popup keeps focus in the actual editor, including on a touch keyboard.
function insertNoteLink(note,label,selection){
  const raw=host.makeLink(note.id,label)
  if(source){
    if(Array.isArray(selection))replaceSource(raw,...selection)
    else replaceSource(raw)
    return
  }
  range=selection;restore()
  const link=document.createElement(raw.startsWith('[[')?'span':'a')
  if(raw.startsWith('[['))link.dataset.wiki=raw.slice(2,-2)
  else link.dataset.local=raw.slice(raw.lastIndexOf('](')+2,-1)
  link.title=note.id;link.contentEditable='false';link.textContent=label
  link.setAttribute('role','link');link.tabIndex=0
  link.dataset.inserted='true'
  if(!document.execCommand('insertHTML',false,link.outerHTML)){
    range.deleteContents();range.insertNode(link)
  }
  const inserted=P.querySelector('[data-inserted]')
  if(inserted){
    delete inserted.dataset.inserted
    range=document.createRange();range.setStartAfter(inserted);range.collapse(true)
    restore()
  }
  change()
}

;(()=>{
  const menu=document.createElement('div')
  menu.id='suggestions';menu.hidden=true;menu.setAttribute('role','listbox')
  menu.setAttribute('aria-label',mbText('選取筆記'));document.body.append(menu)
  let cursor=0,items=[],targetRange,label='',composing=false
  const hide=()=>{menu.hidden=true;targetRange=null}
  const nodeOf=n=>n?.nodeType===1?n:n?.parentElement
  function select(i){
    cursor=(i+items.length)%items.length
    for(const [n,b] of [...menu.children].entries())b.setAttribute('aria-selected',String(cursor===n))
    menu.children[cursor]?.scrollIntoView({block:'nearest'})
  }
  function choose(i){
    const target=items[i],at=targetRange
    hide()
    if(target&&at)insertNoteLink(target,label||target.name,at)
  }
  function inCode(str){
    let fence=''
    const lines=str.split('\n')
    for(const line of lines){
      const token=/^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
      if(token&&!fence)fence=token
      else if(token?.startsWith(fence)&&!line.trim().slice(token.length))fence=''
    }
    return !!fence||(lines.at(-1).match(/`+/g)||[]).length%2===1
  }
  function update(e){
    if(composing||e?.isComposing||document.querySelector('dialog[open]'))return hide()
    let prefix,rect
    const sel=getSelection()
    if(source){
      if(src.selectionStart!==src.selectionEnd)return hide()
      prefix=src.value.slice(0,src.selectionStart)
      if(!prefix.includes('[[')||inCode(prefix)||src.selectionStart<splitDoc(src.value).header.length)return hide()
      const box=src.getBoundingClientRect()
      rect={left:box.left,top:box.top,bottom:Math.max(50,box.top)+25}
    }else{
      const node=sel.anchorNode
      if(!sel.isCollapsed||node?.nodeType!==3||!P.contains(node)||nodeOf(node).closest('pre,code,a,[data-wiki],[data-missing]'))return hide()
      prefix=node.data.slice(0,sel.anchorOffset)
      rect=sel.getRangeAt(0).getBoundingClientRect?.()||P.getBoundingClientRect()
    }
    const m=/(?<![\\!])\[\[([^\[\]\n|]*)(?:\|([^\[\]\n]*))?$/.exec(prefix)
    if(!m)return hide()
    const q=normalize(m[1])
    label=m[2]?.trim()||''
    items=nodes.filter(n=>n.id!==id&&normalize(n.id).includes(q))
      .sort((a,b)=>Number(normalize(b.name).startsWith(q))-Number(normalize(a.name).startsWith(q))).slice(0,40)
    if(!items.length)return hide()
    if(source)targetRange=[m.index,src.selectionStart]
    else{
      targetRange=sel.getRangeAt(0).cloneRange()
      targetRange.setStart(sel.anchorNode,m.index)
    }
    menu.replaceChildren()
    for(const [i,n] of items.entries()){
      const b=document.createElement('button'),p=document.createElement('small')
      b.setAttribute('role','option');b.textContent=n.name;p.textContent=n.p||mbText('根目錄');b.append(p)
      b.onpointerdown=e=>e.preventDefault();b.onclick=()=>choose(i);menu.append(b)
    }
    menu.hidden=false
    const height=window.visualViewport?.height||innerHeight
    menu.style.left=Math.max(8,Math.min(innerWidth-menu.offsetWidth-8,rect.left))+'px'
    menu.style.top=Math.max(6,rect.bottom+menu.offsetHeight+10>height?rect.top-menu.offsetHeight-5:rect.bottom+5)+'px'
    select(0)
  }
  for(const input of [src,P]){
    input.addEventListener('input',update)
    input.addEventListener('compositionstart',()=>{composing=true;hide()})
    input.addEventListener('compositionend',()=>{composing=false;queueMicrotask(update)})
    input.addEventListener('keydown',e=>{
      if(menu.hidden||e.isComposing||composing||e.keyCode===229)return
      if(!['ArrowDown','ArrowUp','Enter','Escape'].includes(e.key)){
        if(['ArrowLeft','ArrowRight','Home','End','Tab'].includes(e.key))hide()
        return
      }
      e.preventDefault();e.stopImmediatePropagation()
      if(e.key==='Escape')hide()
      else if(e.key==='Enter')choose(cursor)
      else select(cursor+(e.key==='ArrowDown'?1:-1))
    },true)
    input.addEventListener('beforeinput',e=>{
      if(!menu.hidden&&e.inputType==='insertParagraph'&&!e.isComposing){
        e.preventDefault();e.stopImmediatePropagation();choose(cursor)
      }
    },true)
  }
  document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))hide()})
  $('scroll').addEventListener('scroll',()=>{if(!menu.hidden&&!source)update()})
  function caret(node,offset=0){
    getSelection().collapse(node,offset)
    range=getSelection().getRangeAt(0).cloneRange();change()
  }
  function box(checked=false){
    const b=document.createElement('input')
    b.type='checkbox';b.checked=checked;b.contentEditable='false';b.setAttribute('aria-label',mbText('完成任務'))
    return b
  }
  P.addEventListener('change',e=>{if(e.target.matches('input[type=checkbox]'))change()})
  const blank=()=>document.createElement('br')
  function makeBlock(line,prefix){
    const quote=prefix==='>',task=/\[([ xX])\]$/.exec(prefix)
    const outer=document.createElement(quote?'blockquote':prefix==='1.'?'ol':'ul')
    const item=document.createElement(quote?'p':'li')
    if(task)item.append(box(task[1]!==' '))
    item.append(blank());outer.append(item);line.replaceWith(outer)
    caret(item,task?1:0)
  }
  function pop(item){
    const list=item.parentElement,parent=list.parentElement
    if(parent.matches('li')){
      const nested=list.cloneNode(false)
      while(item.nextElementSibling)nested.append(item.nextElementSibling)
      if(nested.children.length)item.append(nested)
      parent.after(item)
      if(!list.children.length)list.remove()
      caret(item,item.firstElementChild?.matches('input')?1:0);return
    }
    const p=document.createElement('p'),tail=list.cloneNode(false)
    while(item.nextElementSibling)tail.append(item.nextElementSibling)
    if(list.matches('ol'))tail.start=list.start+list.children.length
    item.querySelector(':scope > input')?.remove()
    p.append(...item.childNodes)
    if(!p.childNodes.length)p.append(blank())
    item.remove();list.after(p)
    if(tail.children.length)p.after(tail)
    if(!list.children.length)list.remove()
    caret(p)
  }
  function current(){
    const sel=getSelection()
    return sel.isCollapsed&&P.contains(sel.anchorNode)?nodeOf(sel.anchorNode)?.closest('li,blockquote > p'):null
  }
  P.addEventListener('keydown',e=>{
    if(e.key!=='Tab'||e.defaultPrevented||composing||e.isComposing)return
    const item=current()
    if(!item?.matches('li'))return
    e.preventDefault()
    if(e.shiftKey)return pop(item)
    const prev=item.previousElementSibling
    if(!prev)return
    const sel=getSelection(),node=sel.anchorNode,offset=sel.anchorOffset
    let nested=prev.lastElementChild
    if(nested?.tagName!==item.parentElement.tagName){
      nested=document.createElement(item.parentElement.localName);prev.append(nested)
    }
    nested.append(item);caret(node,offset)
  })
  P.addEventListener('beforeinput',e=>{
    if(source||e.defaultPrevented||composing||e.isComposing||!e.cancelable)return
    const sel=getSelection(),node=sel.anchorNode,top=directBlock(node)
    if(!sel.isCollapsed||!top||nodeOf(node)?.closest('pre,code,table,figure,a,[data-wiki]'))return
    const item=current(),r=sel.getRangeAt(0).cloneRange()
    r.selectNodeContents(item||top);r.setEnd(node,sel.anchorOffset)
    const prefix=r.toString().replace(/\u00a0/g,' ')
    if(e.inputType==='insertText'&&e.data===' '){
      if(top.matches('p,div')&&!top.querySelector('img,a,[data-wiki]')&&prefix.length===top.textContent.length&&/^(?:[-*]|1\.|>|[-*] \[[ xX]\])$/.test(prefix)){
        e.preventDefault();makeBlock(top,prefix)
      }else if(item?.matches('li')&&/^\[[ xX]\]$/.test(prefix)&&prefix.length===item.textContent.length&&!item.querySelector('input,ol,ul')){
        e.preventDefault();item.replaceChildren(box(prefix[1]!==' '),blank());caret(item,1)
      }
      return
    }
    if(!item)return
    if(e.inputType==='deleteContentBackward'&&!prefix){
      e.preventDefault();pop(item);return
    }
    if(e.inputType!=='insertParagraph')return
    e.preventDefault()
    if(!item.textContent.trim()&&!item.querySelector('img,ul,ol')){pop(item);return}
    const next=document.createElement(item.localName)
    r.selectNodeContents(item);r.setStart(node,sel.anchorOffset)
    const tail=r.extractContents()
    const task=item.querySelector(':scope > input[type=checkbox]')
    if(task)next.append(box())
    next.append(tail)
    if(!next.textContent&&!next.querySelector('br,ul,ol,img'))next.append(blank())
    if(!item.textContent&&!item.querySelector('br'))item.append(blank())
    item.after(next);caret(next,task?1:0)
  })
})()
