'use strict'
// Build a draft plan first. No attachments are registered while reading a file,
// choosing options or rendering snapshots. All limits include existing drafts.
const PptxNotes=(()=>{
  const escape=s=>s.replace(/([\\`*_\[\]<>~|])/g,'\\$1')
    .replace(/^(#{1,6}|[+\-=]|\d+[.)])(?=\s|$)/gm,m=>m.slice(0,-1)+'\\'+m.at(-1))
  function lines(paragraphs,nest){
    return paragraphs.map(p=>{
      const indent=nest&&p.bullet?'    '.repeat(p.lvl):''
      const lead=p.numbered?'1. ':p.bullet?'- ':''
      return indent+lead+escape(p.text).replaceAll('\n','\n'+indent+' '.repeat(lead.length))
    }).join('\n')
  }
  function grid({rows,columns}){
    const width=Math.max(columns.length,...rows.map(r=>r.cells.length))
    if(!width||!rows.length)return ''
    const row=values=>'| '+values.join(' | ')+' |'
    const output=rows.map(r=>row(Array.from({length:width},(_,i)=>{
      const cell=r.cells[i]
      if(!cell||cell.merged)return ''
      return cell.paragraphs.map(p=>escape(p.text).replaceAll('\n','<br>')).join('<br>')
    })))
    output.splice(1,0,row(Array(width).fill('---')))
    return output.join('\n')
  }
  function searchText(slide){
    return [slide.title,...slide.texts.flat().map(p=>p.text),...slide.tables.map(grid)].join('\n').toLowerCase()
  }
  const cite=(deck,slide)=>escape(deck.name.replace(/[\r\n]/g,' '))+' · p. '+slide.number
  const full={text:true,headings:true,nest:true,tables:true,images:true,cite:true}
  async function convert(deck,slides,options,txt,signal,report){
    const blocks=[]
    const expected=slides.reduce((n,s)=>n+(options.images?s.pictures.length:0)+Number(!!options.shot),0)
    if(expected>FolioModel.limits.count)throw Error('count')
    let bytes=0,count=0,length=0
    function add(item){
      if(!item)return
      if(typeof item==='string'){
        length+=item.length
        if(length>1200000)throw Error('length')
      }else{
        const error=FolioModel.capacity(bytes,count,item)
        if(error)throw Error(error)
        bytes+=item.size;count++
      }
      blocks.push(item)
    }
    for(const [i,s] of slides.entries()){
      signal.throwIfAborted()
      report?.(i+1,slides.length)
      const before=blocks.length
      if(options.text){
        const title=s.title?.replace(/\s+/g,' ')
        if(title||options.headings)add((options.headings?'## ':'')+escape(title||txt('投影片 ','Slide ')+s.number))
        for(const group of s.texts)add(lines(group,options.nest))
      }
      if(options.tables)for(const t of s.tables)add(grid(t))
      if(options.images)for(const blob of s.pictures)add(blob)
      if(options.shot){
        const canvas=await PptxCanvas.paint(deck,s,1800,signal)
        try{add(await Attachments.prepare(await PptxCanvas.capture(canvas)))}
        finally{canvas.width=0}
      }
      if(options.notes&&s.notes.length)add('**'+txt('講者備忘稿','Speaker notes')+'**\n\n'+lines(s.notes,options.nest))
      if(options.cite&&blocks.length>before)add(cite(deck,s))
    }
    return blocks
  }
  function plan(work,path,blocks,create){
    const dir=FolioModel.join(VaultLinks.dirname(path),'assets')
    const reserved=new Set(),images=[],dirty=work.dirty
    let bytes=0,count=0
    for(const f of dirty)if(f.blob&&!f.deleted){bytes+=f.blob.size;count++}
    const occupied={has:name=>reserved.has(VaultLinks.key(name))}
    for(const f of work.visible)if(VaultLinks.key(VaultLinks.dirname(f.path))===VaultLinks.key(dir))
      reserved.add(VaultLinks.key(VaultLinks.basename(f.path)))
    const md=blocks.map(item=>{
      if(typeof item==='string')return item
      const error=FolioModel.capacity(bytes,count,item)
      if(error)throw Error(error)
      bytes+=item.size;count++
      const name=newImageName(VaultLinks.basename(path),item.type,occupied)
      const dest=FolioModel.join(dir,name)
      if(!FolioModel.safe(dest)||work.taken(dest))throw Error('path')
      reserved.add(VaultLinks.key(name))
      images.push({path:dest,blob:item})
      return '![](assets/'+linkFile(name)+')'
    }).join('\n\n')
    if(!md)throw Error('empty')
    const existing=create?'':work.db.exact.get(path)?.text||''
    if(existing.length+md.length+8>1200000||new TextEncoder().encode(existing+md).length+8>2500000)throw Error('length')
    if(dirty.length+images.length+Number(!dirty.some(f=>f.path===path))>500)throw Error('capacity')
    return {md,images}
  }
  return {searchText,cite,full,convert,plan}
})()
