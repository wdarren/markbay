// Canonical repository paths remain separate from user-facing aliases/anchors.
const VaultLinks=(()=>{
  const dirname=p=>p.slice(0,Math.max(0,p.lastIndexOf('/')))
  const basename=p=>p.split('/').at(-1)
  const key=p=>p.normalize('NFC').toLowerCase()
  const decode=p=>{try{return decodeURIComponent(p)}catch{return p}}
  function catalog(list){
    const exact=new Map(),folded=new Map(),byName=new Map(),dirs=new Map([['',[]]])
    function record(m,k,f){
      if(!m.has(k))m.set(k,[])
      m.get(k).push(f)
    }
    function ensure(p){
      if(dirs.has(p))return
      const parent=dirname(p)
      ensure(parent)
      dirs.set(p,[]);dirs.get(parent).push({kind:'dir',path:p})
    }
    for(const f of list){
      if(f.kind==='dir'){ensure(f.path);continue}
      exact.set(f.path,f);record(folded,key(f.path),f);record(byName,key(basename(f.path)),f)
      const dir=dirname(f.path)
      ensure(dir);dirs.get(dir).push(f)
    }
    const compare=new Intl.Collator('zh-Hant',{numeric:true,sensitivity:'base'}).compare
    const sort=(a,b)=>Number(b.kind==='dir')-Number(a.kind==='dir')||compare(basename(a.path),basename(b.path))
    for(const items of dirs.values())items.sort(sort)
    return {exact,folded,byName,dirs}
  }
  function resolve(cat,current,raw,wiki=false){
    const s=raw.trim()
    if(!s||s.startsWith('//')||/^[a-z][\w+.-]*:/i.test(s))return null
    const anchor=s.indexOf('#'),head=anchor<0?'':decode(s.slice(anchor+1)),file=anchor<0?s:s.slice(0,anchor)
    if(!file)return {file:cat.exact.get(current),head}
    const rel=decode(file).replace(/\\/g,'/').trim()
    if(/^\s*\/\//.test(rel)||rel.includes('\0'))return null
    const parent=dirname(current),local=parent?parent.split('/'):[]
    const roots=rel.startsWith('/')?[[]]:wiki&&rel.includes('/')&&!rel.startsWith('.')?[[],local]:wiki?[local,[]]:[local]
    const names=/\.md$/i.test(rel)?[rel]:wiki?[rel+'.md',rel]:[rel,rel+'.md']
    for(const name of names){
      for(const root of roots){
        const parts=[...root];let denied=false
        for(const p of name.split('/')){
          if(!p||p==='.')continue
          if(p==='..'){if(!parts.length){denied=true;break}parts.pop()}
          else if(p.startsWith('.')){denied=true;break}
          else parts.push(p)
        }
        if(denied)continue
        const path=parts.join('/'),match=cat.folded.get(key(path))
        const item=cat.exact.get(path)||(match?.length===1?match[0]:null)
        if(item)return {file:item,head}
      }
    }
    if(wiki&&!rel.startsWith('.')){
      for(const name of names){
        const matches=(cat.byName.get(key(basename(name)))||[]).filter(n=>!name.includes('/')||key(n.path).endsWith('/'+key(name)))
        if(matches.length===1)return {file:matches[0],head}
        if(matches.length>1)return {choices:matches,head}
      }
    }
    return null
  }
  function split(md){
    const clean=md.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
    const m=/^---[ \t]*\n([\s\S]*?)\n(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(clean)
    return m?{yaml:m[1],body:clean.slice(m[0].length)}:{yaml:'',body:clean}
  }
  return {dirname,basename,key,resolve,catalog,split}
})()
if(typeof module!=='undefined')module.exports=VaultLinks
