// All persisted locations are relative to this Git tree. References keep the
// original spelling so even an unchanged blob can be resolved at a new path.
const Knowledge=(()=>{
  const {key,resolve,split,basename,dirname,catalog}=VaultLinks
  const {visit,join,inside,safe,escapePath,relative}=FolioModel
  const paths={links:'.markbay/index.json',search:'.markbay/search-index.json'}
  const strings=a=>Array.isArray(a)&&a.every(x=>typeof x==='string')
  const name=p=>basename(p).replace(/\.md$/i,'')
  const list=v=>(Array.isArray(v)?v:[v]).filter(x=>['number','string','boolean'].includes(typeof x)).map(String)
  const unique=a=>[...new Set(a)]
  const fields=(props,...names)=>Object.entries(props).filter(([k])=>names.includes(key(k))).flatMap(([,v])=>v)
  function meta(text){
    const {yaml,body}=split(text),props=Object.create(null),links=[],headings=[]
    if(yaml&&yaml.length<=40000&&!/(?:^|\s)[&*][\w-]+/.test(yaml))try{
      const y=jsyaml.load(yaml,{schema:jsyaml.JSON_SCHEMA})
      if(y&&typeof y==='object'&&!Array.isArray(y))for(const [k,v] of Object.entries(y))props[k]=list(v)
    }catch{} // A malformed front matter block never prevents indexing the body.
    visit(text,(raw,wiki,embed)=>{links.push({raw,wiki,embed})})
    const clean=plain(body)
    const tags=fields(props,'tags','tag').flatMap(s=>s.split(/[\s,]+/)).map(s=>s.replace(/^#/,'')).filter(Boolean)
    for(const m of clean.matchAll(/(?:^|[^\p{L}\p{N}_/])#([\p{L}\p{N}_-]+(?:\/[\p{L}\p{N}_-]+)*)/gu))if(!/^\d+$/.test(m[1]))tags.push(m[1])
    for(const m of body.replace(/^ {0,3}(?:```|~~~)[^\n]*\n[\s\S]*?^ {0,3}(?:```|~~~).*$/gm,'').matchAll(/^ {0,3}#{1,6}\s+(.+)$/gm))headings.push(m[1].trim())
    return {links,props,tags:unique(tags),headings,aliases:unique(fields(props,'alias','aliases').filter(Boolean))}
  }
  // Coarse positional postings. Word order and original prose are not stored.
  // Candidates are verified against live Markdown before showing any result.
  function postings(text){
    const str=key(split(text).body),chunks=[]
    for(let i=0;i<str.length;i+=384){
      const words=str.slice(i,i+384).match(/[a-z0-9_]+|[\p{L}\p{N}]/gu)||[]
      chunks.push(unique(words).sort().join(' '))
    }
    return chunks
  }
  function possible(chunks,q){
    if(!chunks)return true
    const tokens=key(q).match(/[a-z0-9_]+|[\p{L}\p{N}]/gu)||[]
    return tokens.every(t=>chunks.some(c=>c.includes(t))||t.length>1&&[...t].every(ch=>chunks.some(c=>c.includes(ch))))
  }
  function unpack(json,type){
    const data=JSON.parse(json),bySha=new Map(),byPath=new Map()
    if(data.version!==1||data.type!==type||!Array.isArray(data.files)||!Number.isFinite(Date.parse(data.updated)))throw Error(mbText('索引版本或格式不符'))
    for(const item of data.files){
      if(!item||typeof item.path!=='string'||!item.path||byPath.has(item.path)||!/^[a-f0-9]{40}$/.test(item.sha)||!['note','image','file'].includes(item.kind))throw Error(mbText('索引檔案資料錯誤'))
      if(type==='search'){
        if(item.kind!=='note'||!strings(item.chunks))throw Error(mbText('全文索引格式錯誤'))
      }else if(item.kind==='note'){
        if(!strings(item.tags)||!strings(item.headings)||!strings(item.aliases)||!item.props||typeof item.props!=='object'||Array.isArray(item.props)||!Object.values(item.props).every(strings)||
          !Array.isArray(item.links)||item.links.some(l=>typeof l.raw!=='string'||typeof l.wiki!=='boolean'||typeof l.embed!=='boolean'))throw Error(mbText('連結索引格式錯誤'))
      }
      byPath.set(item.path,item)
      bySha.set(item.kind+item.sha,item)
    }
    return {bySha,byPath,updated:data.updated}
  }
  function graph(work,rows,previous){
    const incoming=new Map(),outgoing=new Map(),broken=[],suggestions=new Map()
    const old=previous?.byPath
    if(old){
      const counts=new Map(),dest=new Map()
      for(const f of old.values())counts.set(f.sha,(counts.get(f.sha)||0)+1)
      for(const f of work.visible)if(f.base)dest.set(f.base.sha,dest.has(f.base.sha)?null:f)
      for(const f of old.values()){
        const next=dest.get(f.sha)
        if(next&&counts.get(f.sha)===1&&!work.db.exact.has(f.path)&&!old.has(next.path)&&next.kind===f.kind)suggestions.set(f.path,next.path)
      }
    }
    const oldDb=suggestions.size?catalog([...old.values()]):null
    let count=0
    for(const n of work.notes){
      const out=[]
      outgoing.set(n.path,out)
      for(const l of rows.get(n)?.links||[]){
        const hit=resolve(work.db,n.path,l.raw,l.wiki)
        const edge={...l,source:n.path,target:hit?.file?.path,choices:hit?.choices||[]}
        out.push(edge);count++
        if(!edge.target){
          if(oldDb&&!edge.choices.length)edge.suggest=suggestions.get(resolve(oldDb,n.path,l.raw,l.wiki)?.file?.path)
          broken.push(edge);continue
        }
        if(!incoming.has(edge.target))incoming.set(edge.target,new Set())
        incoming.get(edge.target).add(n.path)
      }
    }
    return {outgoing,incoming,broken,count}
  }
  function destination(db,source,target,wiki,raw=''){
    const suffix=raw.includes('#')?raw.slice(raw.indexOf('#')):''
    if(!wiki)return escapePath(raw.startsWith('/')?'/'+target:relative(source,target))+suffix
    const full=/\.md(?:#|$)/i.test(raw)?target:target.replace(/\.md$/i,'')
    const short=basename(full)
    const path=db.byName.get(key(basename(target)))?.length===1&&resolve(db,source,short,true)?.file?.path===target?short:full
    return (resolve(db,source,path,true)?.file?.path===target?path:'/'+full)+suffix
  }
  function link(db,source,target,wiki,label=name(target)){
    const url=destination(db,source,target,wiki)
    const display=label.replace(/[\r\n]/g,' ')
    if(wiki&&!/[\[\]|]/.test(display+url))return '[['+url+(display===name(target)?'':'|'+display)+']]'
    return '['+display.replace(/[\\[\]]/g,'\\$&')+']('+destination(db,source,target,false)+')'
  }
  function retarget(text,edge,target,db){
    const url=destination(db,edge.source,target,edge.wiki,edge.raw)
    return visit(text,(r,w,e)=>r===edge.raw&&w===edge.wiki&&e===edge.embed?url:null)
  }
  // A preview never mutates the tree. Resolve both sides against complete path
  // catalogs, including references that would silently point to a new namesake.
  function plan(work,g,path,to,assets=true,update=true){
    const group=work.visible.filter(f=>inside(f.path,path))
    if(!group.length||!safe(to)||inside(to,path)||work.taken(to,group))throw Error(mbText('目的地重複、名稱無效或位於來源內。'))
    const map=new Map(group.map(f=>[f.path,to+f.path.slice(path.length)]))
    return finishPlan(work,g,map,[[path,to]],assets,update)
  }
  // Reserve all explicit destinations first. Resolve links only once, against
  // the final catalog, even when the selected notes reference each other.
  function planFiles(work,g,paths,folder,assets=true,update=true){
    if(!work.db.dirs.has(folder))throw Error(mbText('目標已存在或找不到來源。'))
    const map=new Map(),used=new Set()
    for(const path of paths){
      const to=join(folder,basename(path))
      if(!work.db.exact.has(path))throw Error(mbText('目標已存在或找不到來源。'))
      if(path===to)continue
      if(!safe(to)||used.has(key(to))||work.taken(to))throw Error(mbText('檔名或位置衝突，請先調整目的地。')+' '+to)
      map.set(path,to);used.add(key(to))
    }
    if(!map.size)throw Error(mbText('選取的檔案都已在這個資料夾。'))
    return finishPlan(work,g,map,[...map],assets,update)
  }
  function finishPlan(work,g,map,notes,assets,update){
    const kept=new Set(),moved=[],unknown=new Set()
    for(const e of g.broken)for(const f of e.choices)unknown.add(f.path)
    const used=new Set([...map.values()].map(key))
    for(const [path,to] of notes){
      if(work.db.exact.get(path)?.kind!=='note'||dirname(path)===dirname(to))continue
      const dir=join(dirname(path),'assets'),dest=join(dirname(to),'assets')
      for(const e of g.outgoing.get(path)||[]){
        const p=e.target
        if(!p||map.has(p)||!inside(p,dir)||work.db.exact.get(p).kind==='note')continue
        if(!assets||!update||g.incoming.get(p)?.size!==1||unknown.has(p)){kept.add(p);continue}
        const next=dest+p.slice(dir.length)
        let target=next,i=1
        while(work.taken(target)||used.has(key(target))){
          if(++i>1000)throw Error(mbText('附件目的地衝突，請先檢查 assets。'))
          target=next.replace(/(\.[^./]+)$/, ' ('+i+')$1')
        }
        used.add(key(target));map.set(p,target);moved.push(p)
      }
    }
    const after=catalog(work.visible.map(f=>({path:map.get(f.path)||f.path,kind:f.kind})))
    const affected=new Set()
    let references=0
    for(const [source,edges] of g.outgoing)for(const edge of edges){
      if(!edge.target)continue
      const dest=map.get(edge.target)||edge.target
      if(resolve(after,map.get(source)||source,edge.raw,edge.wiki)?.file?.path!==dest){
        affected.add(source);references++
      }
    }
    return {map,affected,references,moved,kept,unknown,update}
  }
  function plain(text){
    // Replace protected ranges with spaces so offsets still address original
    // Markdown, even with a BOM, CRLF, emoji or two identical paragraphs.
    const mask=s=>s.replace(/[^\r\n]/g,' ')
    let result='',last=0
    visit(text,()=>null,(at,len)=>{result+=text.slice(last,at)+mask(text.slice(at,at+len));last=at+len})
    return (result+text.slice(last)).replace(/^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)|https?:\/\/[^\s<>]+|<[^>\n]+>|\[[^\]\n]+\]\[[^\]\n]*\]/gi,mask)
  }
  function mentions(text,names){
    const words=unique(names.filter(x=>x.trim())).sort((a,b)=>b.length-a.length).map(s=>s.replace(/[.*+?^$`{}()|[\]\\]/g,'\\$&'))
    if(!words.length)return []
    const clean=plain(text)
    return [...clean.matchAll(new RegExp(words.join('|'),'giu'))].filter(m=>
      !(/^\w/.test(m[0])&&/\w/.test(clean[m.index-1]||''))&&!(/\w$/.test(m[0])&&/\w/.test(clean[m.index+m[0].length]||'')))
      .map(m=>({at:m.index,label:m[0]}))
  }
  function query(input,scope='all'){
    return (input.match(/\[[^\]]+\]|(?:[^\s"]+|"[^"]*")+/g)||[]).map(s=>{
      const prop=/^\[([^:\]]+)(?::([^\]]*))?\]$/.exec(s)
      if(prop)return {field:'prop',attr:key(prop[1].trim()),q:key((prop[2]||'').trim())}
      const m=/^(file|path|tag|content|heading):(.+)$/i.exec(s)
      return {field:m?key(m[1]):scope,q:key((m?m[2]:s).replace(/^"|"$/g,''))}
    }).filter(t=>t.q||t.attr)
  }
  // A missing content match is tested against the file only after cheap filters.
  function match(f,row,terms){
    const needs=[]
    let score=0
    for(const {field,q,attr} of terms){
      const has=s=>key(s).includes(q)
      if((field==='file'||field==='all')&&has(basename(f.path)))score+=key(name(f.path))===q?100:50
      else if((field==='path'||field==='all')&&has(f.path))score+=25
      else if((field==='heading'||field==='all')&&row?.headings.some(has))score+=35
      else if((field==='tag'||field==='all')&&row?.tags.some(t=>field==='tag'?key(t)===q.replace(/^#/,''):has(t)))score+=30
      else if((field==='prop'||field==='all')&&Object.entries(row?.props||{}).some(([k,v])=>attr?key(k)===attr&&(!q||v.some(t=>key(t)===q)):has(k)||v.some(has)))score+=20
      else if((field==='content'||field==='all')&&f.kind==='note'){needs.push(q);score+=5}
      else return null
    }
    return {score,needs}
  }
  async function blobId(value){
    const enc=new TextEncoder(),bytes=typeof value==='string'?enc.encode(value):new Uint8Array(await value.arrayBuffer())
    const prefix=enc.encode('blob '+bytes.length+'\0'),buf=new Uint8Array(prefix.length+bytes.length)
    buf.set(prefix);buf.set(bytes,prefix.length)
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',buf)),x=>x.toString(16).padStart(2,'0')).join('')
  }
  // Use the same Git blob identity for committed and in-memory attachments.
  // Unknown references are never classified as unreferenced.
  async function assetIndex(work,graph,signal){
    const ambiguous=new Set(),groups=new Map(),items=[]
    for(const edge of graph.broken)for(const f of edge.choices)ambiguous.add(f)
    for(const f of work.visible){
      if(f.kind==='note'||f.kind==='dir'||f.unused)continue
      signal?.throwIfAborted()
      const sha=f.base?.sha||(f.blob&&await blobId(f.blob))
      const sources=[...graph.incoming.get(f.path)||[]]
      const item={f,sources,ambiguous:ambiguous.has(f),group:[]}
      if(sha){
        if(!groups.has(sha))groups.set(sha,[])
        item.group=groups.get(sha)
        item.group.push(item)
      }
      items.push(item)
    }
    return items
  }
  function mergePlan(work,keep){
    const group=keep.group,others=group.filter(i=>i!==keep)
    if(!others.length||!group.includes(keep)||group.some(i=>i.ambiguous||
      work.db.exact.get(i.f.path)!==i.f||i.f.kind!==keep.f.kind))
      throw Error(mbText('請先檢查同名連結或附件類型。'))
    const paths=others.map(i=>i.f.path)
    const redirects=new Map(paths.map(p=>[p,keep.f.path]))
    const after=catalog(work.visible.filter(f=>!redirects.has(f.path)))
    const edits=[]
    for(const path of new Set(others.flatMap(i=>i.sources))){
      const f=work.db.exact.get(path)
      if(f?.text===undefined)throw Error(mbText('原文已變動，請重新檢查。'))
      const next=FolioModel.rewrite(f.text,path,path,work.db,after,redirects)
      // Verify every previously resolved target in the transformed Markdown.
      const targets=(text,db)=>meta(text).links.map(l=>resolve(db,path,l.raw,l.wiki)?.file?.path)
      const original=targets(f.text,work.db),updated=targets(next,after)
      if(original.length!==updated.length||original.some((p,i)=>(redirects.get(p)||p)!==updated[i]))
        throw Error(mbText('請先檢查同名連結或附件類型。'))
      if(next!==f.text)edits.push({f,original:f.text,next})
    }
    return {paths,edits}
  }
  const assetImage=f=>f.kind==='image'&&!f.unused&&/(^|\/)assets\//i.test(f.path)
  function exclusiveImages(work,g,paths){
    const removing=new Set(paths),unknown=new Set(g.broken.flatMap(e=>e.choices))
    return work.visible.filter(f=>{
      if(!assetImage(f)||unknown.has(f)||removing.has(f.path))return false
      const sources=g.incoming.get(f.path)
      return sources?.size&&[...sources].every(p=>removing.has(p))
    })
  }
  // An unlinked image needs evidence from BEFORE a note disappeared. Match both
  // its original path and blob. A renamed, replaced or shared file stays out.
  function traceImages(work,items,history){
    const live=new Set(work.notes.flatMap(f=>[key(f.path),key(basename(f.path)),f.base?.sha]).filter(Boolean))
    const candidates=new Map()
    for(const i of items){
      if(!assetImage(i.f)||i.sources.length||i.ambiguous||!i.f.base)continue
      candidates.set(i.f.base.path,i)
    }
    for(const {files,notes} of history){
      const previous=catalog(files)
      for(const note of notes){
        if(live.has(key(note.path))||live.has(key(basename(note.path)))||live.has(note.sha))continue
        for(const link of meta(note.text).links){
          const hit=resolve(previous,note.path,link.raw,link.wiki)
          const image=hit?.file,item=candidates.get(image?.path)
          if(!item||item.f.base.sha!==image.sha)continue
          item.origins??=new Set()
          item.origins.add(note.path)
        }
      }
    }
  }
  return {assetImage,exclusiveImages,traceImages,assetIndex,mergePlan,paths,name,meta,postings,possible,unpack,graph,link,retarget,plan,planFiles,mentions,query,match,blobId}
})()
