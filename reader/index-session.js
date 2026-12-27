// One instance per accepted Git snapshot. No persistent client-side note cache.
class IndexSession{
  constructor(work,indexes,request,onProgress){
    this.work=work
    this.remote=new Map((indexes||[]).map(f=>[f.path,f]))
    this.read=request
    this.notify=onProgress
    this.rows=new Map()
    work.indexRows=this.rows
    this.search=new Map()
    this.sources=new Map()
    this.errors=new Set()
    this.baseline=null
    this.count=0
    this.closed=false
    this.abort=new AbortController()
    this.full=null
    this.running=false
    this.warning=''
    this.loading=null
  }
  // Reuse only versioned, unedited content from this same repo/branch.
  // This also makes Refresh incremental before the first index commit.
  reuse(previous){
    const cached=new Map()
    for(const [f,row] of previous.rows){
      if(f.base&&f.text===f.original&&(!previous.sources.has(f)||previous.sources.get(f)===f.original)){
        cached.set(f.base.sha,{row,chunks:previous.search.get(f),text:f.original})
      }
    }
    for(const f of this.work.notes){
      const hit=cached.get(f.base?.sha)
      if(!hit||f.text!==undefined)continue
      this.rows.set(f,hit.row)
      if(hit.chunks)this.search.set(f,hit.chunks)
      if(hit.text!==undefined){
        f.text=f.original=hit.text
        this.sources.set(f,hit.text)
      }
    }
  }
  close(){this.closed=true;this.abort.abort()}
  get pending(){return this.work.notes.filter(f=>!this.rows.has(f))}
  get ready(){return !this.running&&!this.pending.length}
  check(){
    if(this.closed||this.abort.signal.aborted)throw Error(mbText('索引工作已取消。'))
  }
  async load(type){
    const item=this.remote.get(Knowledge.paths[type])
    if(!item)return null
    const {text}=await this.read(item,this.abort.signal)
    this.check()
    try{return Knowledge.unpack(text,type)}
    catch{this.warning=mbText('索引損壞或版本不同，已改由原文重建。');return null}
  }
  index(f){
    if(f.text===undefined||this.sources.get(f)===f.text)return
    this.rows.set(f,Knowledge.meta(f.text))
    this.search.delete(f)
    this.sources.set(f,f.text)
    this.errors.delete(f)
  }
  sync(){
    const notes=new Set(this.work.notes)
    for(const f of this.rows.keys())if(!notes.has(f)){
      this.rows.delete(f);this.search.delete(f);this.sources.delete(f)
    }
    for(const f of notes){
      if(f.text!==undefined)this.index(f)
      else if(!this.rows.has(f)){
        const row=this.baseline?.bySha.get('note'+f.base?.sha)
        if(row)this.rows.set(f,row)
      }
    }
  }
  graph(){this.sync();return Knowledge.graph(this.work,this.rows,this.baseline)}
  stop(){this.abort.abort()}
  start(rebuild=false){
    if(this.running)return this.loading
    if(this.abort.signal.aborted){this.abort=new AbortController();this.full=null}
    this.running=true
    this.loading=this.scan(rebuild).catch(e=>{
      if(!this.closed)this.warning=e.message
    }).finally(()=>{this.running=false;if(!this.closed)this.notify()})
    return this.loading
  }
  async scan(rebuild){
    if(rebuild){this.rows.clear();this.sources.clear();this.search.clear();this.full=null;this.baseline=null}
    this.errors.clear();this.warning='';this.count=0
    if(!rebuild&&!this.baseline){
      try{this.baseline=await this.load('links')}
      catch(e){
        if(!['unavailable','encoding','lfs'].includes(e.code))throw e
        this.warning=mbText('無法使用舊索引，已改由原文重建。')
      }
    }
    this.check();this.sync()
    const todo=this.pending
    this.notify()
    const worker=async()=>{
      while(todo.length){
        this.check()
        const f=todo.shift()
        if(!this.work.visible.includes(f))continue
        try{
          await this.read(f,this.abort.signal)
          this.check();this.index(f);this.count++
        }catch(e){
          this.check();this.errors.add(f)
          if(['rate_limited','expired','reauthentication_required','network'].includes(e.code)){todo.length=0;this.warning=e.message}
        }
        if(!this.closed)this.notify()
      }
    }
    await Promise.all([worker(),worker(),worker()])
    this.check();this.sync()
  }
  async ensure(){
    if(this.running)await this.loading
    this.check();this.sync()
    if(this.pending.length)throw Error(mbText('索引尚未完成，請到「索引」重試。'))
  }
  async chunks(f){
    if(f.text!==undefined)this.index(f)
    if(this.search.has(f))return this.search.get(f)
    if(f.text===undefined){
      if(!this.full)this.full=this.load('search').catch(e=>{this.full=null;throw e})
      const cached=(await this.full)?.bySha.get('note'+f.base?.sha)
      this.check()
      if(cached&&f.text===undefined){this.search.set(f,cached.chunks);return cached.chunks}
      if(f.text===undefined)await this.read(f,this.abort.signal)
    }
    this.check();this.index(f)
    const chunks=Knowledge.postings(f.text)
    this.search.set(f,chunks)
    return chunks
  }
  async pack({signal,progress,uploads}={}){
    await this.ensure()
    const updated=new Date().toISOString(),links=[],search=[]
    let done=0
    for(const f of this.work.visible){
      signal?.throwIfAborted()
      if(f.kind==='dir'||f.unused)continue
      // A reviewed upload reserves a 40-character ID for the size check.
      // Its final GitHub receipt supplies the ID without reading the blob again.
      const sha=f.blob?(uploads?uploads.get(f.path).change.receipt.sha:await Knowledge.blobId(f.blob)):
        f.kind==='note'&&(!f.base||f.text!==f.original)?await Knowledge.blobId(f.text):f.base.sha
      const identity={path:f.path,kind:f.kind,sha}
      if(f.kind==='note'){
        search.push({...identity,chunks:await this.chunks(f)})
        signal?.throwIfAborted()
        progress?.(++done)
        const {tags,headings,props,aliases,links:refs}=this.rows.get(f)
        links.push({...identity,tags,headings,props,aliases,links:refs})
      }else links.push(identity)
    }
    signal?.throwIfAborted()
    this.check()
    return Object.entries({links,search}).map(([type,files])=>{
      const to=Knowledge.paths[type],old=this.remote.get(to)
      const text=JSON.stringify({version:1,type,updated,files})
      if(new TextEncoder().encode(text).length>9000000)throw Error(mbText('索引超過 9 MB，請取消勾選索引後提交筆記。'))
      return {from:old?to:null,to,sha:old?.sha||null,text}
    })
  }
}
