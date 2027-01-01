'use strict'
// A single card lives outside the scroll container, including when triggered
// from a split editor. Never load an external page or render the target HTML.
const LinkPreview=(()=>{
  const card=el('div','linkPreview')
  card.id='linkPreview';card.hidden=true
  card.setAttribute('role','dialog')
  document.body.append(card)
  let anchor,request,linger,hold
  function close(){
    clearTimeout(linger);clearTimeout(hold)
    request?.abort();request=null;anchor=null
    card.hidden=true;card.replaceChildren()
  }
  function leave(){
    clearTimeout(linger)
    linger=setTimeout(close,250)
  }
  card.onpointerenter=()=>clearTimeout(linger)
  card.onpointerleave=e=>{if(e.pointerType==='mouse')leave()}
  document.addEventListener('pointerdown',e=>{if(!card.contains(e.target))close()},true)
  document.addEventListener('keydown',e=>{if(e.key==='Escape')close()})
  window.addEventListener('resize',close)
  function describe(md,head){
    const parts=marked.lexer(split(md).body)
    const normal=t=>key(t.trim()).replace(/[\s-]+/g,'-')
    // Use visible heading text for section lookup. The preview never adopts
    // HTML, follows nested links, or starts a renderer for the target note.
    function plain(t){
      if(t.type==='wikilink')return t.data.split('|').at(-1)
      if(t.type==='br')return ' '
      if(t.type==='html')return ''
      if(t.tokens)return t.tokens.map(plain).join('')
      return t.text??t.raw
    }
    const first=parts.find(t=>t.type==='heading'&&t.depth===1)
    const title=first&&plain(first)
    let section='',start=0,end=parts.length
    if(head){
      const i=parts.findIndex(t=>t.type==='heading'&&normal(plain(t))===normal(head))
      if(i<0)return {title,summary:mbText('找不到指定的標題')}
      section=plain(parts[i]);start=i+1
      const j=parts.findIndex((t,n)=>n>i&&t.type==='heading'&&t.depth<=parts[i].depth)
      if(j>=0)end=j
    }else if(parts[0]?.type==='heading')start=1
    let summary=''
    for(const t of parts.slice(start,end)){
      if(['space','def','mbBlock','html'].includes(t.type))continue
      summary+=' '+plain(t)
      if(summary.length>=320)break
    }
    summary=summary.trim().replace(/\s+/g,' ')
    return {title,section,summary:summary.length>260?summary.slice(0,260)+'…':summary||mbText('這篇筆記目前沒有內文。')}
  }
  function place(node){
    const box=node.getBoundingClientRect(),offset=node.ownerDocument.defaultView.frameElement?.getBoundingClientRect()
    const x=box.left+(offset?.left||0),top=box.top+(offset?.top||0),bottom=top+box.height
    const y=bottom+8+card.offsetHeight<innerHeight?bottom+8:top-card.offsetHeight-8
    card.style.left=Math.max(8,Math.min(x-12,innerWidth-card.offsetWidth-8))+'px'
    card.style.top=Math.max(8,Math.min(y,innerHeight-card.offsetHeight-8))+'px'
  }
  async function show(node,hit){
    const {signal}=request=new AbortController()
    card.setAttribute('aria-label',mbText('連結預覽'))
    const bar=el('div','previewHead'),name=el('strong','',hit?.file?title(hit.file):mbText('連結預覽'))
    const dismiss=button('',close,'close')
    dismiss.setAttribute('aria-label',mbText('關閉'))
    bar.append(name,dismiss)
    const content=el('p','',mbText('讀取筆記…'))
    card.replaceChildren(bar,content);card.hidden=false
    if(!hit)content.textContent=mbText('找不到連結目標')
    else if(hit.choices){
      content.textContent=mbText('選擇同名筆記')
      for(const file of hit.choices)card.append(button(file.path,()=>{close();followTarget({file,head:hit.head})},'note','option'))
    }else{
      const file=hit.file
      const open=action(mbText('開啟筆記'),()=>{close();followTarget(hit)},'soft')
      card.append(open);place(node)
      try{
        const data=await getFile(file,signal)
        if(signal.aborted)return
        const {title:heading,section,summary}=describe(file.text??data.text,hit.head)
        name.textContent=heading||title(file)
        if(section)content.before(el('b','',section))
        content.textContent=summary
      }catch(e){if(signal.aborted)return;content.textContent=e.message}
    }
    place(node)
  }
  function bind(root,file,signal){
    const doc=root.ownerDocument
    const find=e=>e.target.closest('[data-local],[data-wiki]')
    let press,consumed
    function start(node,touch){
      if(!node)return
      if(anchor===node&&!touch){clearTimeout(linger);return}
      close()
      const wiki=node.dataset.wiki,raw=wiki?.split('|')[0]||node.dataset.local
      if(!raw||/^(?:[a-z][\w+.-]*:|\/\/)/i.test(raw))return
      const hit=resolve(db,file.path,raw,!!wiki)
      if(hit?.file&&hit.file.kind!=='note'||!hit&&/\.(?:pdf|png|jpe?g|webp|gif)(?:#|$)/i.test(raw))return
      anchor=node
      hold=setTimeout(()=>{
        if(!node.isConnected||signal.aborted||!doc.getSelection().isCollapsed)return close()
        if(touch)consumed=node
        show(node,hit)
      },touch?480:350)
    }
    root.addEventListener('pointerover',e=>{
      if(e.pointerType==='mouse'&&!e.buttons)start(find(e),false)
    })
    root.addEventListener('pointerout',e=>{
      if(e.pointerType==='mouse'&&anchor&&anchor===find(e)&&!anchor.contains(e.relatedTarget)){
        if(card.hidden)close();else leave()
      }
    })
    root.addEventListener('pointerdown',e=>{
      consumed=null;press=null
      if(doc!==document)close()
      if(e.pointerType==='mouse'||!e.isPrimary)return
      press=e;start(find(e),true)
    },true)
    function cancel(){
      if(press&&!consumed)close()
      press=null
    }
    root.addEventListener('pointermove',e=>{
      if(press&&Math.hypot(press.clientX-e.clientX,press.clientY-e.clientY)>10)cancel()
    })
    root.addEventListener('pointerup',cancel)
    root.addEventListener('pointercancel',cancel)
    root.addEventListener('contextmenu',e=>{if(find(e)&&(press||consumed))e.preventDefault()})
    root.addEventListener('click',e=>{
      if(consumed&&consumed===find(e)){e.preventDefault();e.stopImmediatePropagation();consumed=null}
    },true)
    const sc=doc.getElementById('scroll')
    const hide=()=>{if(anchor&&(root.contains(anchor)||!anchor.isConnected))close()}
    const escape=e=>{if(e.key==='Escape')hide()}
    sc.addEventListener('scroll',hide)
    doc.addEventListener('keydown',escape)
    signal.addEventListener('abort',()=>{
      hide()
      sc.removeEventListener('scroll',hide);doc.removeEventListener('keydown',escape)
    },{once:true})
  }
  return {bind,close}
})()
