'use strict'
// Both views use the same Marked tokens. Keep the literal spelling separate
// from the disposable image or error message shown inside an atomic block.
const Notation=(()=>{
  const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  function slot(kind,raw,tag='span'){
    return '<'+tag+' data-mb="'+kind+'">'+escape(raw)+'</'+tag+'>'
  }
  const id=/^\[\^([^\s[\]]+)\]/
  const definition=/^ {0,3}\[\^[^\s[\]]+\]:[^\n]*(?:\n(?:[ \t]*\n)*(?: {4}|\t)[^\n]*)*/
  const display=/^ {0,3}\$\$((?:\\[\s\S]|[^\\$]|\$(?!\$))+)\$\$[ \t]*(?=\n|$)/
  function startBlock(src){
    const at=src.search(/\n {0,3}(?:\$\$|\[\^[^\s[\]]+\]:)/)
    return at<0?-1:at+1
  }
  // A currency amount must not consume the opening dollar of a later formula.
  // Use the same boundaries when scanning the contents of a highlight.
  function inlineMath(src){
    const match=/^\$(?![\s$])(?:\\[^\n]|[^\\$`\n])+(?<!\s)\$(?![\d$])/.exec(src)
    if(!match||/^\$\d+(?:[.,]\d+)*(?:[，。；、！？]|[.,](?![\d$])|\s*(?:[元塊]|[台臺]幣|美元|美金|港幣|日圓)|\s+[a-zA-Z]{2,}\b)/.test(match[0]))return
    return {type:'mbInline',kind:'math',raw:match[0]}
  }
  // Skip complete inline tokens so == inside code, TeX or a link destination
  // cannot end a highlight. Let Marked parse the contents for display.
  function highlight(src,lexer){
    if(!/^==[^\s=]/.test(src))return
    for(let i=2;i<src.length&&src[i]!=='\n';i++){
      if(src[i]==='\\'&&src[i+1]!=='\n'){i++;continue}
      let raw
      if(src[i]==='`')raw=lexer.tokenizer.codespan(src.slice(i))?.raw
      if(src[i]==='$')raw=inlineMath(src.slice(i))?.raw
      if(src[i]==='[')raw=/^\[\[[^\]\n]+\]\]/.exec(src.slice(i))?.[0]||lexer.tokenizer.link(src.slice(i))?.raw
      if(raw){
        if(raw.includes('\n'))return
        i+=raw.length-1
        continue
      }
      if(!src.startsWith('==',i))continue
      if(/\s/.test(src[i-1])&&/[ \t]/.test(src[i+2])){i++;continue}
      if(/[\s=]/.test(src[i-1])||src[i+2]==='=')return
      return {type:'mbInline',kind:'highlight',raw:src.slice(0,i+2),tokens:lexer.inlineTokens(src.slice(2,i))}
    }
  }
  marked.use({extensions:[
    {name:'code',renderer(t){
      return /^mermaid$/i.test(t.lang||'')?slot('mermaid',t.raw.replace(/\n+$/,''),'div'):false
    }},
    {name:'mbBlock',level:'block',start:startBlock,
      tokenizer(src){
        const def=definition.exec(src)
        if(def)return {type:'mbBlock',kind:'definition',raw:def[0]}
        const math=display.exec(src)
        if(math&&math[1].trim())return {type:'mbBlock',kind:'display',raw:math[0]}
      },
      renderer:t=>slot(t.kind,t.raw.replace(/\n+$/,''),'div')
    },
    {name:'mbInline',level:'inline',start:src=>src.search(/\[\^|==|\\?\$/),
      tokenizer(src){
        if(src.startsWith('\\$'))return {type:'mbInline',kind:'dollar',raw:'\\$'}
        const ref=id.exec(src)
        if(ref)return {type:'mbInline',kind:'reference',raw:ref[0]}
        return inlineMath(src)||highlight(src,this.lexer)
      },
      renderer(t){
        if(t.kind==='highlight')return '<mark>'+this.parser.parseInline(t.tokens)+'</mark>'
        return slot(t.kind,t.raw)
      }
    }
  ]})
  function node(n){
    const kind=n.dataset.mb,raw=n.textContent
    const item=document.createElement(n.localName)
    item.dataset.mb=kind
    item.dataset.literal=raw
    item.textContent=kind==='dollar'?'$':raw
    item.contentEditable='false'
    return item
  }
  function parts(kind,raw){
    if(kind==='mermaid'){
      const open=/^ {0,3}(`{3,}|~{3,})[^\n]*\n?/.exec(raw)
      if(!open)return {before:'',text:raw,after:''}
      const close=new RegExp('\\n {0,3}'+open[1][0]+'{'+open[1].length+',}[ \\t]*$').exec(raw)
      return {before:open[0],text:raw.slice(open[0].length,close?.index),after:close?.[0]||''}
    }
    if(kind==='definition'){
      const before=raw.match(/^ {0,3}\[\^[^\s[\]]+\]:[ \t]*/)[0]
      return {before,text:raw.slice(before.length),after:''}
    }
    const before=kind==='display'?raw.match(/^ {0,3}\$\$\n?/)[0]:'$'
    const after=kind==='display'?raw.match(/\n?\$\$[ \t]*$/)[0]:'$'
    return {before,text:raw.slice(before.length,-after.length),after}
  }
  const labels={mermaid:'編輯 Mermaid 圖表',definition:'編輯註腳',math:'編輯數學公式',display:'編輯數學公式'}
  function relabel(root){
    for(const item of root.querySelectorAll('[data-mb][role=button]')){
      item.title=mbText(labels[item.dataset.mb])
      item.setAttribute('aria-label',item.title)
    }
    for(const hint of root.querySelectorAll('[data-mb][data-state=error] small'))
      hint.textContent=mbText('無法預覽，請檢查語法或稍後重試。')
  }
  async function paint(item,draw,edit){
    const {mb:kind,literal}=item.dataset
    if(edit){
      item.tabIndex=0;item.setAttribute('role','button')
      item.title=mbText(labels[kind])
      item.setAttribute('aria-label',item.title)
      item.onclick=e=>{e.preventDefault();e.stopPropagation();edit(item)}
      item.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();edit(item)}}
    }
    if(kind==='definition')return
    const {text}=parts(kind,literal)
    item.dataset.state='loading'
    const live=()=>item.isConnected&&item.dataset.literal===literal
    try{
      const {svg,align,width,height}=await draw(kind,text)
      if(!live())return
      const image=document.createElement('img')
      image.alt=text;image.draggable=false
      image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
      if(width)image.style.width=width
      if(height)image.style.height=height
      await image.decode()
      // WebKit may resolve decode() during ResizeObserver delivery. Publish
      // the new dimensions before layout in the next frame instead.
      await new Promise(requestAnimationFrame)
      if(!live())return
      item.style.verticalAlign=align||''
      item.replaceChildren(image);item.dataset.state='ready'
    }catch{
      if(!live())return
      const warning=document.createElement('small')
      warning.textContent=mbText('無法預覽，請檢查語法或稍後重試。')
      item.replaceChildren(document.createTextNode(literal),warning)
      item.dataset.state='error'
    }
  }
  function show(root,draw,edit){
    return Promise.all([...root.querySelectorAll('[data-mb]:not([data-state])')]
      .filter(item=>Object.hasOwn(labels,item.dataset.mb)).map(item=>paint(item,draw,edit)))
  }
  // When a restored page starts out shorter than its rendered diagrams,
  // scrollTop can be clamped. Retry once unless the reader has taken over.
  function restore(root,sc,top,ready){
    sc.scrollTop=top
    if(!top||!ready||!root.querySelector('[data-state=loading]'))return
    const ctrl=new AbortController(),cancel=()=>ctrl.abort()
    for(const event of ['wheel','pointerdown','keydown','touchstart']){
      sc.ownerDocument.addEventListener(event,cancel,{capture:true,passive:true,signal:ctrl.signal})
    }
    ready.then(()=>{
      if(root.isConnected&&!ctrl.signal.aborted&&!root.hidden)sc.scrollTop=top
      cancel()
    })
  }
  return {node,parts,show,paint,relabel,restore}
})()
