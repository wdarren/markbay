// Convert clipboard content off the live document. Never adopt source nodes, URLs or styles.
;(()=>{
  const say=(zh,en)=>mbText.isEnglish()?en:zh
  const urlFor=(raw,base)=>{
    try{
      if(!raw)return ''
      const u=new URL(raw,base||undefined)
      if(!/^https?:$/.test(u.protocol)||u.username||u.password)return ''
      return u.href.replaceAll('(','%28').replaceAll(')','%29')
    }catch{return ''}
  }
  function grid(table){
    const rows=[]
    for(const [y,tr] of Array.from(table.rows).entries()){
      const row=rows[y]??=[]
      let x=0
      for(const td of tr.cells){
        while(row[x]!==undefined)x++
        const w=Math.min(td.colSpan,60),h=Math.min(td.rowSpan,table.rows.length-y)
        if(x+w>100||y>=500)throw Error('table')
        for(let j=0;j<h;j++)for(let i=0;i<w;i++)(rows[y+j]??=[])[x+i]=i||j?null:td
        x+=w
      }
    }
    return rows
  }
  function readHTML(html){
    const tmp=document.createElement('template')
    tmp.innerHTML=html
    const root=tmp.content
    const base=urlFor(root.querySelector('base[href]')?.getAttribute('href')||html.match(/^SourceURL:(https?:\/\/\S+)/im)?.[1])
    const images=[],doc=document.createElement('div')
    function copy(src,dest,depth=0){
      if(depth>70)throw Error('depth')
      for(const n of src.childNodes){
        if(n.nodeType===3){
          const v=n.parentElement?.closest('pre')?n.data:n.data.replace(/[\n\t\r ]+/g,' ')
          if(v.trim()||dest!==doc)dest.append(v)
          else if(v&&dest.lastChild&&!dest.lastElementChild?.matches('h1,h2,h3,h4,h5,h6,p,div,table,ul,ol'))dest.append(' ')
          continue
        }
        const tag=n.localName
        if(!tag||n.hidden||/^(script|style|template|svg|math|meta|link|base|noscript|form|object|embed|iframe|button|input|video|audio|canvas|select|textarea)$/.test(tag))continue
        if(tag==='img'){
          if(n.width===1||n.height===1)continue
          const raw=n.getAttribute('src')||n.getAttribute('data-src')||''
          const stub=document.createElement('span')
          const alt=(n.getAttribute('alt')||'').replace(/[\r\n\[\]]/g,' ').slice(0,180)
          images.push({stub,alt,raw,url:urlFor(raw,base)})
          dest.append(stub);continue
        }
        if(tag==='table'){
          const rows=grid(n),width=Math.max(0,...rows.map(r=>r.length))
          if(!width)continue
          const table=document.createElement('table')
          rows.forEach((row,y)=>{
            const tr=table.insertRow()
            for(let i=0;i<width;i++){
              const td=document.createElement(y?'td':'th')
              if(row[i])copy(row[i],td,depth+1)
              tr.append(td)
            }
          })
          dest.append(table);continue
        }
        let safe=/^(p|h[1-6]|strong|em|b|i|u|del|s|strike|blockquote|br|hr|ul|ol|li|pre|code|a|div)$/.test(tag)?tag:
          /^(article|section|header|main|figure|figcaption)$/.test(tag)?'div':'span'
        if(safe==='span'&&(n.style?.fontWeight==='bold'||Number(n.style?.fontWeight)>=600))safe='strong'
        if(safe==='span'&&n.style?.fontStyle==='italic')safe='em'
        const out=document.createElement(safe)
        if(tag==='a'){
          const href=urlFor(n.getAttribute('href')||'',base)
          if(href)out.setAttribute('href',href)
        }
        if(tag==='ol'&&n.start>1)out.start=n.start
        copy(n,out,depth+1)
        if(out.matches('p,div,blockquote,h1,h2,h3,h4,h5,h6,pre,ol,ul')&&dest.lastChild&&!(dest.lastChild.nodeType===1&&dest.lastChild.matches('p,div,blockquote,h1,h2,h3,h4,h5,h6,pre,table,ol,ul')))dest.append('\n\n')
        dest.append(out)
      }
    }
    copy(root,doc)
    return {doc,images}
  }
  async function picture(item,file,signal){
    let blob=file
    if(!blob&&item.url.startsWith('https:'))blob=await parent.Sources.download(item.url,'image',signal)
    if(!blob&&/^data:image\/(png|jpeg|gif|webp);base64,/i.test(item.raw)&&item.raw.length<13333400){
      const [head,data]=item.raw.split(',')
      blob=new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:head.slice(5,-7)})
    }
    if(!blob||blob.size>10000000||!/^image\/(png|gif|jpeg|webp)$/.test(blob.type))return
    const sig=new Uint8Array(await blob.slice(0,12).arrayBuffer())
    const header=btoa(String.fromCharCode(...sig))
    if(!/^(iVBORw0KGgo|\/9j\/|R0lGOD|UklGR)/.test(header))return
    return host.prepareImage(blob)
  }
  function richHTML(md,inline=false){
    restore()
    const tmp=renderMD(md)
    hydrate(tmp.content)
    const first=tmp.content.firstElementChild
    const single=first?.matches('p')&&tmp.content.childElementCount===1
    const block=!single&&first?.matches('blockquote,table,pre,figure,div[data-mb],h1,h2,h3,h4,h5,h6,ol,ul')
    const html=(block?'<p><br></p>':'')+(single?first.innerHTML:tmp.innerHTML)+(inline?'&nbsp;':'')
    if(!document.execCommand('insertHTML',false,html))return false
    const sel=getSelection()
    if(sel.rangeCount&&P.contains(sel.anchorNode))range=sel.getRangeAt(0).cloneRange()
    decorate(P,true);change()
    if(P.querySelector('[data-mb]:not([data-state])'))renderNotation()
    return true
  }
  // Autofocus puts the caret before the title. Until a position has been chosen,
  // leave headings and front matter intact and append citations at the end.
  let chosePosition=false
  for(const type of ['pointerdown','keydown','input','paste']){
    for(const node of [P,src])node.addEventListener(type,()=>{chosePosition=true},true)
  }
  function defaultPosition(){
    if(chosePosition)return
    chosePosition=true
    if(source){
      expandSource()
      src.setSelectionRange(src.value.length,src.value.length)
      if(src.value&&!src.value.endsWith('\n\n'))replaceSource(src.value.endsWith('\n')?'\n':'\n\n')
      return
    }
    let p=P.lastElementChild
    if(!p?.matches('p')||p.textContent.trim()||p.querySelector('img')){
      p=document.createElement('p');p.append(document.createElement('br'));P.append(p)
    }
    range=document.createRange();range.setStart(p,0);range.collapse(true)
    restore()
    p.scrollIntoView({block:'nearest'})
  }
  function put(md,block=false){
    if(!host.active())return false
    defaultPosition()
    if(source){
      if(block)insertBlock(md)
      else{bodyCursor();replaceSource(md+' ')}
    }else if(!richHTML(md,!block))return false
    host.changedSource()
    return true
  }
  window.insertCitation=put
  window.addClip=async(blob,md)=>{
    const before=cur().md
    blob=await host.prepareImage(blob)
    if(!host.active()||!allowFile(blob))return false
    if(cur().md!==before){toast(mbText('筆記已變更，請重新插入圖片。'));return false}
    const name=imageName(blob.type)
    if(!registerFile(name,blob))return false
    return put(md+'\n\n![](assets/'+linkFile(name)+')',true)
  }
  const abort=new AbortController()
  window.addEventListener('pagehide',()=>abort.abort(),{once:true})
  async function pasteWeb({doc,images},files,plain){
    const original=source,atRange=range?.cloneRange(),atText=src.selectionStart,before=cur().md
    const results=new Map(),endText=src.selectionEnd
    let warning=''
    if(images.length){
      toast(say('正在整理圖片…','Preparing images…'))
      // Keep document order, but never hold the whole unbounded download set.
      const items=images.slice(0,100),accepted=[]
      if(images.length>100)warning=say('單次最多 100 個新附件。','Limit of 100 new attachments.')
      for(let i=0;i<items.length&&!abort.signal.aborted;i+=3){
        const group=items.slice(i,i+3)
        const blobs=await Promise.all(group.map(item=>picture(item,images.length===1?files[0]:null,abort.signal).catch(()=>null)))
        if(!host.active()||abort.signal.aborted)return
        for(const [j,blob] of blobs.entries()){
          if(!blob)continue
          const over=host.attachmentError([...accepted,blob])
          if(over){warning=over;continue}
          accepted.push(blob);results.set(group[j],blob)
        }
      }
    }
    if(!host.active()||abort.signal.aborted)return
    if(cur().md!==before||source!==original){
      toast(say('筆記已變更，請在插入位置重新貼上。','Note changed. Paste again at the insertion point.'));return
    }
    if(atRange)range=atRange
    let missed=0
    for(const item of images){
      const blob=results.get(item)
      if(blob){
        const name=imageName(blob.type)
        if(registerFile(name,blob)){
          const im=document.createElement('img')
          im.dataset.file=name;im.dataset.alt=item.alt
          item.stub.replaceWith(im);continue
        }
      }
      missed++
      const alt=item.alt||say('原圖','Original image')
      if(item.url){
        const a=document.createElement('a')
        a.href=item.url;a.textContent=alt
        const wrapper=item.stub.closest('a')
        if(wrapper)wrapper.removeAttribute('href')
        item.stub.replaceWith(a)
      }else item.stub.replaceWith(alt)
    }
    // Preserve inline runs and remove HTML whitespace between block elements.
    const holder=document.createElement('div')
    holder.append(...doc.childNodes);doc.append(holder)
    const md=visualBlocks(doc)[0].text.trim()||plain
    if(source){src.setSelectionRange(atText,endText);insertBlock(md)}
    else if(!richHTML(md))pasteText(plain)
    if(warning)toast(warning)
    else if(missed)toast(say('部分圖片無法下載，已保留可用的原圖連結。','Some images could not be saved. Available links were kept.'))
    else if(images.length)toast(say('已將圖片暫存至 assets/','Images staged in assets/'))
    host.changedSource()
  }
  const fallback=document.onpaste
  let plainKey=false
  document.addEventListener('keydown',e=>{plainKey=(e.metaKey||e.ctrlKey)&&e.shiftKey&&e.key.toLowerCase()==='v'},true)
  document.addEventListener('keyup',()=>{plainKey=false},true)
  document.onpaste=e=>{
    if(!host.active()||!e.clipboardData||(!P.contains(e.target)&&e.target!==src))return fallback(e)
    const data=e.clipboardData,text=data.getData('text/plain'),html=data.getData('text/html')
    const node=getSelection().anchorNode?.parentElement
    if(plainKey){
      plainKey=false;e.preventDefault()
      if(source)replaceSource(text)
      else document.execCommand('insertText',false,text)
      return
    }
    if(!source&&node?.closest('pre,code,td,th'))return fallback(e)
    if(!html||html.length>3000000||!/<(?:a\s|h[1-6]|strong|b\b|em\b|i\b|img|li|ol|ul|blockquote|table|pre|p\b|div\b)/i.test(html))return fallback(e)
    const files=[...data.files].filter(f=>f.type.startsWith('image/'))
    let content
    try{content=readHTML(html)}catch{return fallback(e)}
    if(!content.doc.textContent.trim()&&!content.images.length)return fallback(e)
    if(files.length&&!content.doc.textContent.trim()&&files.length>=content.images.length)return fallback(e)
    e.preventDefault()
    pasteWeb(content,files,text).catch(()=>toast(say('無法轉換，請改用純文字貼上。','Could not convert. Try pasting as plain text.')))
  }
  P.addEventListener('click',e=>{
    const a=e.target.closest('a')
    if(!a||e.defaultPrevented||e.button!==0||e.shiftKey&&(a.dataset.local||a.dataset.wiki))return
    const href=a.getAttribute('href')
    // Keep text selection and Alt/Option-click available for editing the label.
    if(e.shiftKey||e.altKey||!getSelection().isCollapsed){
      e.preventDefault();e.stopImmediatePropagation();return
    }
    if(!e.metaKey&&!e.ctrlKey&&host.sourceLink(a.dataset.local||href,true)){
      e.preventDefault();e.stopImmediatePropagation();return
    }
    // Browsers suppress normal anchor navigation inside contenteditable.
    // Local links still go through the vault resolver in frame.js.
    if(!href)return
    e.preventDefault()
    if(/^(?:https?:\/\/|mailto:)/i.test(href))window.open(a.href,'_blank','noopener,noreferrer')
  },true)
  P.addEventListener('input',()=>host.changedSource())
  src.addEventListener('input',()=>host.changedSource())
  window.keepCaret=()=>{
    if(source)return
    const sel=getSelection()
    if(!sel.rangeCount||!P.contains(sel.focusNode))return
    const r=sel.getRangeAt(0).cloneRange();r.collapse(false)
    const box=r.getBoundingClientRect(),sc=$('scroll'),view=sc.getBoundingClientRect()
    if(box.height&&box.bottom>view.bottom-18)sc.scrollTop+=box.bottom-view.bottom+36
    else if(box.height&&box.top<view.top+8)sc.scrollTop+=box.top-view.top-24
  }
  window.addEventListener('resize',()=>requestAnimationFrame(window.keepCaret))
})()
