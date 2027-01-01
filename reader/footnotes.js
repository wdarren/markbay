'use strict'
// Number only the reader's DOM. The editor keeps references and definitions
// in their original positions, including named ids and continuation lines.
function footnotes(article){
  const defs=new Map(),items=new Map()
  for(const node of article.querySelectorAll('[data-mb="definition"]')){
    const raw=node.dataset.literal,name=raw.match(/\[\^([^\]]+)\]/)[1]
    if(!defs.has(name)){defs.set(name,raw);node.remove()}
  }
  if(!defs.size)return
  const section=el('section','footnotes'),list=el('ol')
  section.append(el('strong','',mbText('註腳')),list)
  function reveal(node){
    for(let parent=node.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true
    node.focus({preventScroll:true});node.scrollIntoView({block:'center'})
  }
  function entry(name){
    if(items.has(name))return items.get(name)
    const number=items.size+1,row=el('li'),body=el('div'),item={number,row}
    row.tabIndex=-1;row.dataset.footnote=name
    const content=Notation.parts('definition',defs.get(name)).text.replace(/^(?: {4}|\t)/gm,'')
    const tmp=el('template')
    tmp.innerHTML=marked.parse(content,{renderer,gfm:true,breaks:true})
    for(const n of tmp.content.childNodes)body.append(clean(n))
    row.append(body)
    const back=button('↩',()=>reveal(item.last),null,'footBack')
    back.title=mbText('返回引用位置');back.setAttribute('aria-label',back.title+' '+number)
    item.back=back;row.append(back);list.append(row);items.set(name,item)
    return item
  }
  for(const ref of article.querySelectorAll('[data-mb="reference"]')){
    const name=ref.dataset.literal.slice(2,-1)
    if(!defs.has(name))continue
    const item=entry(name),sup=el('sup')
    const jump=button(String(item.number),e=>{
      e.preventDefault();e.stopPropagation()
      item.last=jump;reveal(item.row)
    },null,'footRef')
    jump.setAttribute('aria-label',mbText('註腳')+' '+item.number)
    item.last??=jump
    sup.append(jump);ref.replaceWith(sup)
  }
  for(const name of defs.keys())if(!items.has(name)){
    const item=entry(name)
    item.back.remove()
    item.row.prepend(el('code','','[^'+name+'] '))
  }
  article.append(section)
}
