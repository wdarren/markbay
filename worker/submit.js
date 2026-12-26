const keepPath=p=>typeof p==='string'&&p.endsWith('/.gitkeep')&&pathOK(p.slice(0,-9))
const tracked=p=>keepPath(p)||pathOK(p)&&(isImage(p)||isText(p)||isDocument(p))
// Every write uses the verified branch and repo, with a second live check.
async function submit(session,q,scope){
  const {repo:REPO,branch}=scope
  const {base,message,changes}=q
  if(scope.mode!=='write'||q.confirm!==REPO+'@'+branch||base!==scope.sha||!hex(base)||typeof message!=='string'||!message.trim()||message.length>240||!Array.isArray(changes)||!changes.length||changes.length>502)return fail('invalid_commit')
  if(changes.filter(c=>!indexPath(c?.to)).length>500)return fail('invalid_commit')
  const repo=await metadata(session,REPO,true)
  if(repo.repo!==REPO||repo.id!==scope.repoId||repo.visibility!==scope.visibility)return fail('target_changed',409)
  const readHead=()=>branchHead(session,REPO,branch)
  const head=await readHead()
  if(head.protected)return fail('read_only',403)
  if(head.sha!==base)return fail('revision_changed',409)
  const tree=await snapshotTree(session,REPO,head)
  const files=new Map(tree.tree.map(f=>[f.path,f]))
  const removed=new Set(),added=new Set(),edits=[]
  for(const c of changes){
    if(!c||typeof c!=='object'||Object.keys(c).some(k=>!['from','to','sha','text','image','pdf'].includes(k)))return fail('invalid_commit')
    if(c.pdf!=null&&(!c.to||!isPDF(c.to)||c.from!==null||c.image!=null||c.text!=null||typeof c.pdf!=='string'||c.pdf.length>8266668||c.pdf.length%4||!/^JVBERi0[a-zA-Z0-9+/]*={0,2}$/.test(c.pdf)))return fail('invalid_pdf',422)
    if(!c.from&&!c.to)return fail('invalid_commit')
    const index=indexPath(c.to)
    if(index||indexPath(c.from)){
      // Never rename, remove or repurpose an index as a regular file.
      if(!index||c.from!==null&&c.from!==c.to||typeof c.text!=='string'||c.image!=null||bytesFor(c.text).length>9000000)return fail('invalid_commit')
      try{
        const data=JSON.parse(c.text)
        if(data.version!==1||data.type!==(c.to.endsWith('/index.json')?'links':'search')||!Array.isArray(data.files))return fail('invalid_commit')
      }catch{return fail('invalid_commit')}
    }
    const original=files.get(c.from)
    if(c.from!==null){
      if((!index&&!tracked(c.from))||removed.has(c.from)||!hex(c.sha)||original?.sha!==c.sha||original.type!=='blob'||original.mode!=='100644')return fail('invalid_commit')
      removed.add(c.from)
    }else if(c.sha!==null)return fail('invalid_commit')
    if(c.to===null){if(c.text!=null||c.image!=null)return fail('invalid_commit');continue}
    if((!index&&!tracked(c.to))||added.has(c.to)||/[\\:*?"<>|#\[\]]/.test(c.to))return fail('invalid_commit')
    added.add(c.to)
    if(original&&c.from.split('.').at(-1).toLowerCase()!==c.to.split('.').at(-1).toLowerCase())return fail('invalid_commit')
    if(c.pdf!=null){
      // Only new attachments explicitly staged by the user are accepted.
      if(atob(c.pdf).length>6200000)return fail('too_large',413)
    }else if(c.image!=null){
      if(c.text!=null||!isImage(c.to)||typeof c.image!=='string'||c.image.length>8500000||c.image.length%4||!/^(?:iVBORw0KGgo|\/9j\/|R0lGOD|UklGR)[a-zA-Z0-9+/]*={0,2}$/.test(c.image))return fail('invalid_image',422)
    }else if(c.text!=null&&!index){
      if(typeof c.text!=='string'||c.text.length>1200000||c.text.includes('\0')||!(isText(c.to)||keepPath(c.to)&&c.text===''))return fail('invalid_commit')
    }else if(!index&&(!original||c.to===c.from))return fail('invalid_commit')
    edits.push(c)
  }
  const occupied=new Set([...files.values()].filter(f=>f.type!=='tree'&&!removed.has(f.path)).map(f=>f.path.toLowerCase()))
  for(const p of added){
    const k=p.toLowerCase()
    if(occupied.has(k))return fail('collision',409)
    occupied.add(k)
  }
  for(const p of occupied){
    const segments=p.split('/')
    while(segments.length>1){segments.pop();if(occupied.has(segments.join('/')))return fail('collision',409)}
  }
  // A ref update is the only publish step. No force, auto-retry or blind overwrite.
  const ops=[]
  for(const path of removed)if(!added.has(path))ops.push({path,mode:'100644',type:'blob',sha:null})
  const send=(route,body)=>repoCall(session,REPO,'git/'+route,'POST',body)
  // Text can be created in the tree request. Binary data needs a Git blob.
  const binaries=edits.filter(c=>c.image!=null||c.pdf!=null)
  if(binaries.length>35||binaries.reduce((sum,c)=>sum+atob(c.pdf??c.image).length,0)>7400000)return fail('too_large',413)
  for(const c of edits){
    const op={path:c.to,mode:'100644',type:'blob'}
    if(c.image!=null||c.pdf!=null){
      const blob=await send('blobs',{encoding:'base64',content:c.pdf??c.image})
      if(!hex(blob.sha))return fail('tool_error',502)
      op.sha=blob.sha
    }else if(c.text!=null)op.content=c.text
    else op.sha=c.sha
    ops.push(op)
  }
  const updated=await send('trees',{base_tree:head.commit.tree.sha,tree:ops})
  if(!hex(updated.sha)||updated.sha===head.commit.tree.sha)return fail('empty_commit',422)
  const commit=await send('commits',{tree:updated.sha,parents:[base],message:message.trim()})
  if(!hex(commit.sha))return fail('tool_error',502)
  const before=await readHead()
  if(before.protected)return fail('read_only',403)
  if(before.sha!==base)return fail('revision_changed',409)
  const ref=await repoCall(session,REPO,'git/refs/heads/'+refPath(branch),'PATCH',
    {sha:commit.sha,force:false}).catch(e=>e instanceof Response?e:null)
  const check=await readHead().catch(()=>null)
  if(check?.sha===commit.sha)return reply({ok:true,sha:commit.sha})
  if(hex(check?.sha)&&check.sha!==base)return fail('revision_changed',409,{candidate:commit.sha})
  if(check?.sha===base&&ref instanceof Response)return ref
  return fail('verify_commit',502,{candidate:commit.sha})
}
