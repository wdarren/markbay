// In-memory working tree. Original paths and object IDs never follow renames.
const FolioModel=(()=>{
  const {dirname,basename,resolve,catalog,key}=VaultLinks
  const join=(dir,name)=>dir?dir+'/'+name:name
  const inside=(p,root)=>p===root||p.startsWith(root+'/')
  const bytes=s=>new TextEncoder().encode(s).length
  const safe=p=>p&&p.length<1700&&p.split('/').every(n=>n.trim()===n&&n&&!n.startsWith('.')&&!/[\\:*?"<>|#\[\]\u0000-\u001f\u007f]|[.]$|%(?:25|2e|2f|5c|00)/i.test(n)&&bytes(n)<248)
  function relative(source,target){
    const parts=target.split('/'),origin=dirname(source).split('/').filter(Boolean)
    while(origin.length&&parts.length>1&&origin[0]===parts[0]){origin.shift();parts.shift()}
    return '../'.repeat(origin.length)+parts.join('/')
  }
  function escapePath(p){return p.replace(/[\s%#()[\]<>"&`]/gu,c=>encodeURIComponent(c).replace('(','%28').replace(')','%29'))}
  // Leave escaped text, fenced examples, inline code and remote URLs alone.
  function visit(md,fn,skip){
    const expr=/^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\1[`~]*[ \t]*$|(?![\s\S]))|<!--[\s\S]*?-->|(`+)[^`\n]*?\2|\\.|!?\[\[([^\]\n]+)\]\]|!?\[(?:\\.|[^\[\]\\\n])*\]\(\s*(<[^>\n]+>|(?:\\.|[^\s()\\]|\([^()\n]*\))+)(?:[ \t]+(?:"[^"\n]*"|'[^'\n]*'))?\s*\)|^ {0,3}\[(?!\^)[^\]\n]+\]:[ \t]*(<[^>\n]+>|\S+)/gm
    return md.replace(expr,(all,fence,code,wiki,normal,ref,offset)=>{
      skip?.(offset,all.length)
      const token=normal||ref
      if(!wiki&&!token)return all
      const raw=wiki?wiki.split('|')[0].trim():token.replace(/^<|>$/g,'')
      const pos=wiki?all.indexOf(raw,all.indexOf('[[')+2):all.indexOf(token,ref?all.indexOf(']:')+2:all.indexOf('](')+2)+(token.startsWith('<')?1:0)
      if(!raw||pos<0||raw.startsWith('#')||/^(?:[a-z][\w+.-]*:|\/\/)/i.test(raw))return all
      const replacement=fn(raw,!!wiki,all.startsWith('!'),offset+pos)
      return replacement==null?all:all.slice(0,pos)+replacement+all.slice(pos+raw.length)
    })
  }
  function rewrite(md,oldPath,newPath,before,after,renames){
    return visit(md,(raw,wiki)=>{
      const match=resolve(before,oldPath,raw,wiki)?.file
      if(!match)return
      const dest=renames.get(match.path)||match.path
      if(resolve(after,newPath,raw,wiki)?.file?.path===dest)return
      const suffix=raw.includes('#')?raw.slice(raw.indexOf('#')):''
      if(wiki){
        const next=dest.endsWith('.md')&&!/\.md(?:#|$)/i.test(raw)?dest.slice(0,-3):dest
        const short=basename(next)
        const updated=!raw.split('#')[0].includes('/')&&resolve(after,newPath,short,true)?.file?.path===dest?short:next
        return (resolve(after,newPath,updated,true)?.file?.path===dest?updated:'/'+next)+suffix
      }
      return escapePath(raw.startsWith('/')?'/'+dest:relative(newPath,dest))+suffix
    })
  }
  const change=f=>!f.base?(f.deleted?'':'新增'):f.deleted?'刪除':f.base.path!==f.path?'移動':f.text!==f.original?'修改':''
  const rawFile=f=>({...f,base:{...f}})
  const build=entries=>catalog(entries.filter(x=>!x.deleted))
  function denormalize(f,md){
    const original=f.original??f.text
    if(original?.startsWith('\uFEFF'))md='\ufeff'+md.replace(/^\uFEFF/,'')
    if(original?.includes('\r\n'))md=md.replace(/\r?\n/g,'\r\n')
    return md
  }
  // Decimal MB. Only image insertions are reference-managed. A PDF is an
  // explicit "Attach" action and remains pending even without an inline link.
  const limits={image:10_000_000,pdf:6_200_000,bytes:50_000_000,count:100}
  function capacity(bytes,count,item){
    if(!item?.size||item.size>(item.type==='application/pdf'?limits.pdf:limits.image))return 'single'
    if(count>=limits.count)return 'count'
    if(bytes+item.size>limits.bytes)return 'total'
    return ''
  }
  class Drafts{
    constructor(rows){this.entries=rows.map(rawFile);this.rebuild()}
    rebuild(){
      this.visible=this.entries.filter(f=>!f.deleted)
      this.db=build(this.entries)
      this.linkCache=new WeakMap()
      this.managed=this.visible.filter(f=>!f.base&&f.blob&&f.kind==='image')
      this.checkImages()
    }
    // Keep excluded blobs in the in-memory catalog for Undo and name reservation.
    // Resolve links from current text first, then the index for unopened notes.
    checkImages(){
      if(!this.managed.length)return false
      const used=new Set()
      for(const note of this.notes){
        const input=note.text??this.indexRows?.get(note)?.links
        if(input==null)continue
        let cached=this.linkCache.get(note)
        if(cached?.input!==input){
          const refs=new Set()
          const add=(raw,wiki)=>{
            const hit=resolve(this.db,note.path,raw,wiki)
            if(hit?.file?.blob)refs.add(hit.file)
            for(const candidate of hit?.choices||[])if(candidate.blob)refs.add(candidate)
          }
          if(typeof input==='string')visit(input,add)
          else for(const {raw,wiki} of input)add(raw,wiki)
          cached={input,refs};this.linkCache.set(note,cached)
        }
        for(const f of cached.refs)used.add(f)
      }
      let changed=false
      for(const f of this.managed){
        const unused=!used.has(f)
        if(unused!==f.unused)changed=true
        f.unused=unused
      }
      return changed
    }
    get dirty(){return this.entries.filter(f=>!f.unused&&change(f))}
    usage(){
      let bytes=0,count=0,images=0,excluded=0,saved=0
      for(const f of this.visible){
        if(!f.blob)continue
        if(f.unused){excluded++;saved+=f.blob.size;continue}
        bytes+=f.blob.size;count++
        if(f.kind==='image')images++
      }
      return {bytes,count,images,excluded,saved}
    }
    get notes(){return this.visible.filter(x=>x.kind==='note')}
    update(f,text){
      const next=denormalize(f,text)
      if(f.text!==next)this.lastMove=null
      f.text=next;f.size=bytes(next)
      return this.checkImages()
    }
    create(path,kind,blob){
      if(!safe(path))throw Error(mbText('名稱無效，請移除特殊符號或過長文字。'))
      if(this.taken(path))throw Error(mbText('已經有同名項目。'))
      const f={path,kind,size:blob?.size||0}
      if(kind==='note')f.text=''
      if(blob)f.blob=blob
      this.lastMove=null;this.entries.push(f);this.rebuild()
      return f
    }
    taken(path,except=[]){
      const k=key(path)
      return this.visible.some(f=>!except.includes(f)&&(key(f.path)===k||key(f.path).startsWith(k+'/')||f.kind!=='dir'&&k.startsWith(key(f.path)+'/')))
    }
    // Keep the actual draft objects (including new files) until undo or commit.
    removeFiles(paths,edits=[]){
      const files=[...new Set(paths)].map(path=>this.db.exact.get(path))
      if(!files.length||files.some(f=>!f||f.unused))throw Error(mbText('目標已存在或找不到來源。'))
      if(edits.some(({f,original})=>this.db.exact.get(f.path)!==f||f.text!==original))throw Error(mbText('原文已變動，請重新檢查。'))
      this.lastMove=null
      this.lastDeletion={files,edits}
      for(const {f,next} of edits){f.text=next;f.size=bytes(next)}
      for(const f of files)f.deleted=true
      // New files have no Git deletion to submit. Only the undo record owns them.
      this.entries=this.entries.filter(f=>!f.deleted||f.base)
      this.rebuild()
    }
    undoDeletion(){
      if(!this.lastDeletion)return
      const {files,edits}=this.lastDeletion
      if(edits.some(({f,next})=>f.text!==next))throw Error(mbText('原文已變動，請重新檢查。'))
      const conflict=files.find(f=>this.taken(f.path))
      if(conflict)throw Error(mbText('原路徑已被占用，請先移開同名檔案。')+' '+conflict.path)
      for(const {f,original} of edits){f.text=original;f.size=bytes(original)}
      for(const f of files){
        f.deleted=false
        if(!f.base)this.entries.push(f)
      }
      this.lastDeletion=null
      this.rebuild()
    }
    remove(path){
      this.lastDeletion=this.lastMove=null
      for(const f of this.visible)if(inside(f.path,path))f.deleted=true
      this.entries=this.entries.filter(f=>!f.deleted||f.base)
      this.rebuild()
    }
    move(path,target,only=null){
      if(path===target)return 0
      if(!safe(target)||inside(target,path))throw Error(mbText('無法移到這個位置，請檢查名稱和資料夾。'))
      const group=only?[only]:this.visible.filter(f=>inside(f.path,path))
      if(!group.length||this.taken(target,group)&&!only)throw Error(mbText('目標已存在或找不到來源。'))
      const map=new Map(group.map(f=>[f.path,target+f.path.slice(path.length)]))
      return this.moveMany(map)
    }
    moveMany(map,updateLinks=true){
      const group=this.visible.filter(f=>map.has(f.path))
      if(!group.length||group.length!==map.size||new Set([...map.values()].map(key)).size!==map.size)throw Error(mbText('移動清單已變動或目的地重複。'))
      for(const next of map.values())if(!safe(next)||this.taken(next,group))throw Error(mbText('檔名或位置衝突，請先調整目的地。'))
      const after=build(this.visible.map(f=>({...f,path:map.get(f.path)||f.path})))
      const edits=[]
      for(const n of this.notes){
        if(!updateLinks||n.text===undefined)continue
        const val=rewrite(n.text,n.path,map.get(n.path)||n.path,this.db,after,map)
        if(val!==n.text)edits.push([n,val])
      }
      const snapshot=[...new Set([...group,...edits.map(([f])=>f)])].map(f=>({f,path:f.path,text:f.text,size:f.size}))
      for(const f of group)f.path=map.get(f.path)
      for(const [n,md] of edits)this.update(n,md)
      this.lastMove=snapshot
      this.lastDeletion=null
      this.rebuild()
      return edits.length
    }
    undoMove(){
      if(!this.lastMove)return
      for(const {f,path,text,size} of this.lastMove)Object.assign(f,{path,text:text??f.original,size})
      this.lastMove=null;this.rebuild()
    }
    discard(f){
      if(!f.base){
        if(f.kind==='dir'&&this.visible.some(x=>x!==f&&inside(x.path,f.path)))throw Error(mbText('請先移出或捨棄資料夾內的項目。'))
        this.entries=this.entries.filter(x=>x!==f)
      }else{
        if(this.taken(f.base.path,[f])&&f.kind!=='dir')throw Error(mbText('原路徑已被占用，請先移開同名檔案。'))
        if(!f.deleted&&f.path!==f.base.path)this.move(f.path,f.base.path,f)
        Object.assign(f,f.base,{text:f.original,deleted:false})
      }
      this.lastDeletion=this.lastMove=null;this.rebuild()
    }
    reset(){
      this.lastDeletion=this.lastMove=null
      this.entries=this.entries.filter(f=>f.base).map(f=>({...rawFile(f.base),original:f.original,text:f.original}))
      this.rebuild()
    }
    refs(n){
      const targets=new Set(),missing=new Set()
      visit(n.text||'',(raw,wiki)=>{
        const f=resolve(this.db,n.path,raw,wiki)?.file
        if(f)targets.add(f.path)
        else missing.add(raw)
      })
      return {targets,missing}
    }
    reconcile(rows){
      this.lastDeletion=this.lastMove=null
      // A remote edit of an original, or a new occupant of the destination,
      // must be resolved before replacing the baseline.
      const remote=new Map(rows.map(f=>[f.path,f]))
      const dirty=this.dirty,occupied=new Set(dirty.map(f=>f.base?.path).filter(Boolean))
      const conflicts=dirty.filter(f=>f.base&&remote.get(f.base.path)?.sha!==f.base.sha||
        !f.deleted&&!occupied.has(f.path)&&remote.has(f.path)||
        !f.deleted&&rows.some(r=>!occupied.has(r.path)&&(r.kind!=='dir'&&f.path.startsWith(r.path+'/')||f.kind!=='dir'&&r.path.startsWith(f.path+'/'))))
      if(conflicts.length)return conflicts
      this.entries=rows.filter(f=>!occupied.has(f.path)).map(rawFile).concat(dirty)
      this.rebuild()
      return []
    }
  }
  function diff(a='',b=''){
    const x=a?a.split(/\r?\n/):[],y=b?b.split(/\r?\n/):[]
    let left=0,right=0
    while(left<x.length&&left<y.length&&x[left]===y[left])left++
    while(right<x.length-left&&right<y.length-left&&x.at(-1-right)===y.at(-1-right))right++
    const lines=[],sx=x.length-right,sy=y.length-right
    const out=(type,text)=>lines.push({type,text})
    for(let i=Math.max(0,left-2);i<left;i++)out(' ',x[i])
    let i=left,j=left
    const dp=[]
    if(sx>left&&sy>left&&(sx-left)*(sy-left)<900000&&sx-left<6000){
      for(let r=sx;r>=left;r--){
        dp[r]=new Uint32Array(sy-left+1)
        if(r<sx)for(let s=sy-1;s>=left;s--){
          const k=s-left
          dp[r][k]=x[r]===y[s]?dp[r+1][k+1]+1:Math.max(dp[r][k+1],dp[r+1][k])
        }
      }
    }
    while(i<sx||j<sy){
      if(i<sx&&j<sy&&x[i]===y[j]){out(' ',x[i++]);j++}
      else if(i<sx&&(j===sy||!dp.length||dp[i+1][j-left]>=dp[i][j+1-left]))out('-',x[i++])
      else out('+',y[j++])
    }
    for(let r=sx;r<Math.min(x.length,sx+2);r++)out(' ',x[r])
    return lines
  }
  return {Drafts,limits,capacity,change,join,inside,relative,visit,diff,escapePath,rewrite,safe}
})()
