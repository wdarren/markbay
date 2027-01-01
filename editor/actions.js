// Keep structural edits outside the browser's HTML drop/import path. Bookmark
// the actual nodes so Undo restores the same link without allocating a blob.
const ImageActions=(()=>{
  const undo=[],redo=[]
  const guide=document.createElement('div')
  guide.id='dropGuide';guide.hidden=true;guide.setAttribute('aria-hidden','true')
  document.body.append(guide)
  function focus(parent,before){
    P.focus({preventScroll:true})
    const offset=before?[...parent.childNodes].indexOf(before):parent.childNodes.length
    const sel=getSelection()
    sel.collapse(parent,Math.max(0,offset));range=sel.getRangeAt(0).cloneRange()
  }
  function run(forward,backward){
    const before=cur().md
    unpic();forward();change()
    if(before===cur().md)return
    undo.push({before,after:cur().md,forward,backward,layout:sourceLayout})
    if(undo.length>80)undo.shift()
    redo.length=0
    host.changedSource()
  }
  function history(kind){
    const back=kind==='undo',from=back?undo:redo,to=back?redo:undo,op=from.at(-1)
    // Let native typing, IME edits and paste undo first.
    if(!op||source||sourceLayout!==op.layout||cur().md!==(back?op.after:op.before))return false
    unpic();(back?op.backward:op.forward)()
    to.push(from.pop());change();host.changedSource()
    return true
  }
  function clear(){undo.length=redo.length=0}
  P.addEventListener('input',e=>{
    if(!e.inputType?.startsWith('history'))redo.length=0
  })
  function remove(node){
    if(!P.contains(node))return
    const parent=node.parentNode,next=node.nextSibling
    run(()=>{node.remove();focus(parent,next)},()=>{parent.insertBefore(node,next);focus(parent,node)})
  }
  function imageText(node){
    return visualBlocks({childNodes:[node]})[0].text
  }
  P.addEventListener('dragstart',e=>{
    const img=e.target.closest('img[data-file]')
    if(!img||source)return
    drag=img.closest('figure')||img
    unpic()
    e.dataTransfer.clearData()
    e.dataTransfer.setData('text/plain',imageText(drag))
    e.dataTransfer.effectAllowed='copyMove'
  })
  function finish(){drag=null;guide.hidden=true}
  document.addEventListener('dragend',finish)
  document.addEventListener('drop',finish)
  P.addEventListener('dragleave',e=>{if(!P.contains(e.relatedTarget))guide.hidden=true})
  function target(y){
    const list=[...P.children].filter(el=>!el.hasAttribute('data-fold-hidden'))
    let bottom=P.getBoundingClientRect().top
    for(const el of list){
      const box=el.getBoundingClientRect()
      if(y<(box.top+box.bottom)/2||el===list.at(-1)&&el.dataset.placeholder&&!el.textContent)
        return {before:el,y:(bottom+box.top)/2}
      bottom=box.bottom
    }
    return {before:null,y:bottom+4}
  }
  function over(e){
    const box=P.getBoundingClientRect(),sc=$('scroll'),view=sc.getBoundingClientRect()
    if(e.clientY<view.top+26)sc.scrollTop-=16
    if(e.clientY>view.bottom-26)sc.scrollTop+=16
    e.dataTransfer.dropEffect=e.ctrlKey?'copy':'move'
    const line=target(e.clientY)
    guide.hidden=false
    guide.style.left=box.left+'px';guide.style.width=box.width+'px'
    guide.style.top=Math.min(view.bottom-4,Math.max(view.top+4,line.y))+'px'
  }
  function drop(e){
    const node=drag,{before}=target(e.clientY),copy=e.ctrlKey
    finish()
    if(!P.contains(node)||source||!copy&&(before===node||node.parentNode===P&&before===node.nextSibling))return
    const parent=node.parentNode,next=node.nextSibling
    const part=copy?node.cloneNode(true):node
    const figure=part.matches('figure')?part:document.createElement('figure')
    figure.contentEditable='false'
    run(()=>{
      if(part!==figure)figure.append(part)
      P.insertBefore(figure,before);focus(P,before)
    },()=>{
      figure.remove()
      if(!copy)parent.insertBefore(node,next)
      focus(parent,next)
    })
  }
  function boundary(back){
    const sel=getSelection()
    if(!sel.isCollapsed||!sel.rangeCount)return
    const block=directBlock(sel.anchorNode)
    if(!block?.matches('p,div')||block.hasAttribute('data-fold-hidden'))return
    const r=document.createRange()
    r.selectNodeContents(block)
    if(back)r.setEnd(sel.anchorNode,sel.anchorOffset)
    else r.setStart(sel.anchorNode,sel.anchorOffset)
    if(r.toString()||r.cloneContents().querySelector('br,img'))return
    const other=back?block.previousElementSibling:block.nextElementSibling
    if(!other||other.hasAttribute('data-fold-hidden'))return
    if(other.matches('figure'))return ()=>remove(other)
    if(!other.matches('p,div')||!other.textContent||!block.textContent)return
    const left=back?other:block,right=back?block:other
    const rows=EditorCaret.blocks(),i=rows.findIndex(b=>b.node===left)
    if(i<0||rows[i+1]?.node!==right)return
    const between=cur().md.slice(rows[i].at+rows[i].raw.length,rows[i+1].at)
    if(!/^\n(?:[ \t]*\n)+$/.test(between))return
    const previous=right.dataset.gap,shorter=between.split('\n').length-2
    return ()=>run(()=>{right.dataset.gap=String(shorter)},()=>{
      if(previous==null)delete right.dataset.gap
      else right.dataset.gap=previous
    })
  }
  document.addEventListener('keydown',e=>{
    if(source||e.defaultPrevented||e.isComposing||document.querySelector('dialog[open]'))return
    if(pic&&['Backspace','Delete'].includes(e.key)){
      e.preventDefault();remove(pic);return
    }
    if(!(e.ctrlKey||e.metaKey)||!P.contains(e.target))return
    const k=e.key.toLowerCase()
    if((k==='z'||k==='y')&&history(k==='y'||e.shiftKey?'redo':'undo'))e.preventDefault()
  })
  for(const type of ['copy','cut'])document.addEventListener(type,e=>{
    if(source||!pic||!e.clipboardData)return
    e.preventDefault()
    e.clipboardData.setData('text/plain',imageText(pic))
    if(type==='cut')remove(pic)
  })
  P.addEventListener('beforeinput',e=>{
    if(source||!e.cancelable||e.defaultPrevented||e.isComposing)return
    if(e.inputType==='historyUndo'||e.inputType==='historyRedo'){
      if(history(e.inputType==='historyUndo'?'undo':'redo'))e.preventDefault()
      return
    }
    if(!['deleteContentForward','deleteContentBackward'].includes(e.inputType))return
    const action=boundary(e.inputType==='deleteContentBackward')
    if(action){e.preventDefault();action()}
  })
  return {remove,history,over,drop,clear,run}
})()
