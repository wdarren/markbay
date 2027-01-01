// Map a DOM range to the literal Markdown of its own block. Identical paragraphs
// stay distinguishable, and Markdown punctuation never becomes visible text.
const EditorCaret=(()=>{
  function blocks(){
    const rows=[],head=splitDoc(cur().md).header.length
    if(sourceLayout)MarkdownLayout.write(sourceLayout,visualBlocks(P),(node,at,raw)=>{
      rows.push({node,at:head+at,raw})
    })
    return rows
  }
  function runs({node,raw,at}){
    const out=[],walk=document.createTreeWalker(node,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT)
    let pos=0
    for(let n=walk.nextNode();n;n=walk.nextNode()){
      if(n.parentElement?.closest('[data-mb]'))continue
      if(n.nodeType===1){
        if(n.dataset.literal){
          const at=raw.indexOf(n.dataset.literal,pos)
          if(at>=0)pos=at+n.dataset.literal.length
          continue
        }
        if(n.matches('img')){
          const end=raw.slice(pos).match(/!\[\[[^\n]*?\]\]|!\[.*?\]\((?:<[^>]+>|[^)]+)\)/)
          if(end)pos+=end.index+end[0].length
        }else if(n.matches('br')){
          const next=raw.indexOf('\n',pos)
          if(next>=0)pos=next+1
        }
        continue
      }
      if(!n.length)continue
      const text=n.data.replace(/\u00a0/g,' ')
      let start=raw.indexOf(text,pos)
      if(start>=0){
        out.push({n,start:at+start,end:at+start+n.length,offset:0})
        pos=start+n.length
      }else{
        // Escaped punctuation and entities can interrupt a visible text run.
        for(let i=0;i<n.length;i++){
          const p=raw.indexOf(text[i],pos)
          if(p>=0)pos=p
          out.push({n,start:at+pos,end:at+Math.min(raw.length,pos+1),offset:i})
          pos=Math.min(raw.length,pos+1)
        }
      }
      if(n.parentElement?.matches('a,[data-wiki]')&&!n.nextSibling){
        const tail=raw.slice(pos).match(/^(?:\]\([^)]*\)|\]\]|\]\[[^\]]*\])/)
        if(tail)pos+=tail[0].length
      }
    }
    return out
  }
  function toSource(rows,node,off){
    if(node===P)return rows.find(r=>r.node===P.childNodes[off])?.at??cur().md.length
    const row=rows.find(r=>r.node===directBlock(node))
    if(!row)return cur().md.length
    const positions=runs(row)
    const hit=positions.find(r=>r.n===node&&off<=r.offset+r.end-r.start)
    if(hit)return hit.start+off-hit.offset
    const r=document.createRange()
    r.setStart(node,off);r.collapse(true)
    return positions.find(item=>r.comparePoint(item.n,item.offset)>=0)?.start??row.at+row.raw.length
  }
  function toVisual(rows,at){
    const row=rows.findLast(r=>r.at<=at)??rows[0]
    if(!row)return [P.firstChild||P,0]
    if(row.node.matches?.('figure,hr,[data-mb]'))return [P,[...P.childNodes].indexOf(row.node)+Number(at>row.at)]
    const list=runs(row)
    const hit=list.find(r=>r.end>=at)??list.at(-1)
    return hit?[hit.n,hit.offset+Math.max(0,Math.min(at,hit.end)-hit.start)]:[row.node,0]
  }
  function projected(at){
    for(const gap of gaps)if(at>=gap.at)at=Math.max(gap.at,at-gap.len)
    return at
  }
  function top(){
    const rect=document.createRange()
    if(source){
      const walk=document.createTreeWalker(mirror,NodeFilter.SHOW_TEXT)
      let pos=src.selectionDirection==='backward'?src.selectionStart:src.selectionEnd
      while(walk.nextNode()){
        const n=walk.currentNode
        if(pos<n.length){rect.setStart(n,pos);rect.setEnd(n,pos+1);break}
        pos-=n.length
      }
    }else{
      const sel=getSelection()
      if(!P.contains(sel.focusNode))return
      rect.setStart(sel.focusNode,sel.focusOffset);rect.collapse(true)
    }
    const box=rect.getBoundingClientRect?.()
    return box?.height?box.top:undefined
  }
  function capture(){
    const y=top(),sc=$('scroll'),view=sc.getBoundingClientRect()
    const scroll={y:y>=view.top-1&&y<view.bottom?y:null,ratio:sc.scrollTop/Math.max(1,sc.scrollHeight-sc.clientHeight)}
    if(source)return {...scroll,a:absoluteOffset(src.selectionStart),b:absoluteOffset(src.selectionEnd),back:src.selectionDirection==='backward'}
    const sel=getSelection(),r=sel.rangeCount&&P.contains(sel.focusNode)?sel.getRangeAt(0):range
    if(!r||!P.contains(r.startContainer)||!sourceLayout)return {...scroll,a:splitDoc(cur().md).header.length}
    const rows=blocks()
    return {...scroll,a:toSource(rows,r.startContainer,r.startOffset),b:toSource(rows,r.endContainer,r.endOffset),
      back:!sel.isCollapsed&&sel.anchorNode===r.endContainer&&sel.anchorOffset===r.endOffset}
  }
  function restorePosition({a,b=a,back,y,ratio}){
    if(source){
      src.focus({preventScroll:true})
      src.setSelectionRange(projected(a),projected(b),back?'backward':'forward')
    }else{
      const rows=blocks(),start=toVisual(rows,a),end=toVisual(rows,b)
      P.focus({preventScroll:true})
      const sel=getSelection()
      if(back)sel.setBaseAndExtent(...end,...start)
      else sel.setBaseAndExtent(...start,...end)
      range=sel.getRangeAt(0).cloneRange()
    }
    const sc=$('scroll'),now=top()
    if(y!=null&&now!=null)sc.scrollTop+=now-y
    else sc.scrollTop=ratio*Math.max(0,sc.scrollHeight-sc.clientHeight)
  }
  return {capture,restore:restorePosition,blocks}
})()
