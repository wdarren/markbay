// Capture the original Markdown *between* visual blocks as well as their text.
// This snapshot stays fixed across keystrokes (including an empty Enter followed
// by typing). A new snapshot is needed only after rendering new source.
const MarkdownLayout=(()=>{
  const withoutBreaks=s=>s.replace(/\n+$/,'')
  const atx=row=>/^H[1-6]$/.test(row.tag)&&/^ {0,3}#{1,6}(?:[ \t]|$)/.test(row.text)
  const gap=(left,right)=>atx(left)||atx(right)||!left.text||!right.text?'\n':'\n\n'
  const prose=row=>row?.tag==='P'||row?.tag==='DIV'
  function capture(body,rows,tokens){
    let pos=0
    const spans=[]
    for(const token of tokens){
      const start=body.indexOf(token.raw,pos)
      if(start<0)throw Error('Cannot locate Markdown block')
      pos=start+token.raw.length
      if(token.type==='space'||token.type==='def')continue
      spans.push({start,end:start+withoutBreaks(token.raw).length,type:token.type,depth:token.depth})
    }
    const blocks=[]
    let i=0
    for(const row of rows){
      if(row.placeholder&&!row.text)continue
      const first=spans[i++]
      if(!first)throw Error('Missing Markdown block')
      if(first.type==='heading'?row.tag!=='H'+first.depth:/^H[1-6]$/.test(row.tag))throw Error('Heading does not match source')
      const end=first.end
      blocks.push({...row,start:first.start,end,raw:body.slice(first.start,end),idx:blocks.length})
    }
    if(i!==spans.length)throw Error('Missing visual block')
    for(let j=0;j<blocks.length-1;j++)blocks[j].after=body.slice(blocks[j].end,blocks[j+1].start)
    return {body,blocks,prefix:body.slice(0,blocks[0]?.start??body.length),
      suffix:blocks.length?body.slice(blocks.at(-1).end):''}
  }
  function write(layout,rows,locate){
    const {body,blocks,prefix,suffix}=layout
    // Browsers may clone the empty note's placeholder when splitting it.
    // Keep explicit lines, but ignore a lone placeholder again after undo.
    rows=rows.filter((r,i)=>!r.placeholder||r.text||r.continuation||rows[i+1]?.continuation)
    if(rows.length===blocks.length&&rows.every((r,i)=>r.gap==null&&r.text===blocks[i].text&&r.tag===blocks[i].tag)){
      if(locate)rows.forEach((r,i)=>locate(r.node,blocks[i].start,blocks[i].raw))
      return body
    }
    // DOM identity distinguishes duplicate paragraphs with different raw syntax.
    // When the browser rebuilds a node during undo, match its unchanged content.
    const originals=new Map(blocks.map(b=>[b.node,b]))
    const matches=rows.map(r=>originals.get(r.node))
    const used=new Set(matches)
    const spare=new Map(),key=r=>r.tag+'\0'+r.text
    for(const b of blocks)if(!used.has(b)){
      const k=key(b)
      if(!spare.has(k))spare.set(k,[])
      spare.get(k).push(b)
    }
    for(let i=0;i<rows.length;i++)if(!matches[i]){
      const b=spare.get(key(rows[i]))?.shift()
      if(b){matches[i]=b;used.add(b)}
    }
    const parts=[]
    for(const [i,r] of rows.entries()){
      let old=matches[i]
      if(!old&&rows.length===blocks.length&&!used.has(blocks[i]))old=blocks[i]
      const same=old&&old.text===r.text&&old.tag===r.tag
      const text=same?old.raw:r.text,prev=parts.at(-1)
      // An Enter inside prose adds one Markdown line. Group the two halves
      // before applying the original gap to the next independent block.
      // The browser can keep the original node on either side of the split.
      if(r.continuation&&prose(r)&&prose(prev)&&!(prev.old&&old)){
        if(locate)prev.segments.push([r.node,prev.text.length+1,text])
        prev.text+='\n'+text
        prev.old??=old
      }else parts.push({...r,old,text,segments:locate?[[r.node,0,text]]:null})
    }
    let result=prefix
    const emitted=new Set()
    for(let i=0;i<parts.length;i++){
      const here=parts[i],next=parts[i+1]
      if(locate)for(const [node,offset,raw] of here.segments)locate(node,result.length+offset,raw)
      result+=here.text
      if(!next)continue
      const original=here.old?.after
      if(original!=null)emitted.add(here.old)
      if(next.gap!=null&&prose(here)&&prose(next)&&!original?.trim()){
        result+='\n'.repeat(Number(next.gap))
      }else if(original!=null&&here.old.idx+1===next.old?.idx){
        // Unmodified neighbors (including a paragraph directly followed by a
        // heading) keep the exact original gap. A newly formatted paragraph
        // may need a blank separator where an ATX heading previously stood.
        const retyped=here.tag!==here.old.tag||next.tag!==next.old.tag
        result+=retyped&&original==='\n'?gap(here,next):original
      }else if(original!=null){
        const following=parts[i+2]
        if(!next.old&&following?.old&&following.old.idx===here.old.idx+1&&
           atx(here)&&!atx(following)&&original.startsWith('\n\n')){
          result+='\n';next.after=original
        }else result+=original==='\n'?gap(here,next):original
      }else result+=here.after??gap(here,next)
    }
    // Invisible reference definitions must survive deletion of an adjacent
    // visual paragraph as well. Keep the original final newline convention.
    for(const b of blocks)if(b.after?.trim()&&!emitted.has(b))result+=b.after
    return result+suffix
  }
  return {capture,write}
})()
