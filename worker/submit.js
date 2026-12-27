const keepPath=p=>typeof p==='string'&&p.endsWith('/.gitkeep')&&pathOK(p.slice(0,-9))
const tracked=p=>keepPath(p)||pathOK(p)&&(isImage(p)||isText(p)||isDocument(p))
// A receipt is valid only for this session, repository, branch, parent commit,
// destination, blob and size. A client-supplied Git object ID is never enough.
function receiptData(session,scope,to,{sha,size}){
  return bytesFor(JSON.stringify(['attachment-v1',session.sid,scope.repoId,scope.repo,scope.visibility,scope.branch,scope.sha,to,sha,size]))
}
async function writableHead(session,scope){
  const repo=await metadata(session,scope.repo,true)
  if(repo.repo!==scope.repo||repo.id!==scope.repoId||repo.visibility!==scope.visibility)throw fail('target_changed',409)
  const head=await branchHead(session,scope.repo,scope.branch)
  if(head.protected)throw fail('read_only',403)
  if(head.sha!==scope.sha)throw fail('revision_changed',409)
  return head
}
function binarySize(to,content){
  if(!pathOK(to)||/[\\:*?"<>|#\[\]]/.test(to)||typeof content!=='string'||content.length%4)return 0
  const pdf=isPDF(to)
  if(pdf?!content.startsWith('JVBERi0'):!isImage(to)||!/^(?:iVBORw0KGgo|\/9j\/|R0lGOD|UklGR)/.test(content))return 0
  const size=content.length/4*3-(content.endsWith('==')?2:content.endsWith('=')?1:0)
  if(size>(pdf?6_200_000:10_000_000))throw fail('too_large',413)
  // Bound validation cost even for a 10 MB file. Avoid a large decoded copy.
  if(/[^A-Za-z0-9+/=]/.test(content)||content.slice(0,-2).includes('=')||/=[^=]$/.test(content))return 0
  return size
}
async function uploadAttachments(session,q,scope,env){
  if(q.base!==scope.sha||q.confirm!==scope.repo+'@'+scope.branch||!Array.isArray(q.items)||!q.items.length||q.items.length>8)return fail('invalid_commit')
  let bytes=0
  const items=q.items.map(item=>{
    if(!item||keysOf(item)!=='content,to')throw fail('invalid_commit')
    const size=binarySize(item.to,item.content)
    if(!size)throw fail('invalid_image',422)
    if((bytes+=size)>10_000_000)throw fail('too_large',413)
    return {...item,size}
  })
  await writableHead(session,scope)
  const key=await grantKey(env),receipts=[]
  for(const {to,content,size} of items){
    const blob=await repoCall(session,scope.repo,'git/blobs','POST',{encoding:'base64',content})
    if(!hex(blob.sha))throw fail('tool_error',502)
    const receipt={sha:blob.sha,size}
    const mac=await crypto.subtle.sign('HMAC',key,receiptData(session,scope,to,receipt))
    receipts.push({...receipt,proof:base64url(mac)})
  }
  return reply({ok:true,receipts})
}
// Every write uses the verified branch and repo, with a second live check.
async function submit(session,q,scope,env){
  const {repo:REPO,branch}=scope
  const {base,message,changes}=q
  if(scope.mode!=='write'||q.confirm!==REPO+'@'+branch||base!==scope.sha||!hex(base)||typeof message!=='string'||!message.trim()||message.length>240||!Array.isArray(changes)||!changes.length||changes.length>502)return fail('invalid_commit')
  if(changes.filter(c=>!indexPath(c?.to)).length>500)return fail('invalid_commit')
  const readHead=()=>branchHead(session,REPO,branch)
  const head=await writableHead(session,scope)
  const tree=await snapshotTree(session,REPO,head)
  const files=new Map(tree.tree.map(f=>[f.path,f]))
  const removed=new Set(),added=new Set(),edits=[]
  let byteCount=0,count=0,verificationKey
  for(const c of changes){
    if(!c||typeof c!=='object'||Object.keys(c).some(k=>!['from','to','sha','text','image','pdf','receipt'].includes(k)))return fail('invalid_commit')
    const binary=c.receipt!=null||c.image!=null||c.pdf!=null
    if(binary){
      if(!c.to||c.from!==null||c.text!=null||[c.receipt,c.image,c.pdf].filter(v=>v!=null).length!==1)return fail('invalid_image',422)
      let size
      if(c.receipt!=null){
        const r=c.receipt
        if(!pathOK(c.to)||!isPDF(c.to)&&!isImage(c.to)||!hex(r.sha)||!Number.isSafeInteger(r.size)||r.size<=0||
           r.size>(isPDF(c.to)?6_200_000:10_000_000)||typeof r.proof!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(r.proof))return fail('invalid_commit')
        verificationKey??=await grantKey(env)
        if(!await crypto.subtle.verify('HMAC',verificationKey,unbase(r.proof),receiptData(session,scope,c.to,r)))return fail('invalid_commit')
        size=r.size
      }else{
        // Tabs opened on v1.7.0 can still submit their inline attachments.
        size=binarySize(c.to,c.pdf??c.image)
        if(!size||isPDF(c.to)!==(c.pdf!=null))return fail('invalid_image',422)
      }
      if(++count>100||(byteCount+=size)>50_000_000)return fail('too_large',413)
    }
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
    if(c.text!=null&&!index){
      if(typeof c.text!=='string'||c.text.length>1200000||c.text.includes('\0')||!(isText(c.to)||keepPath(c.to)&&c.text===''))return fail('invalid_commit')
    }else if(!index&&!binary&&(!original||c.to===c.from))return fail('invalid_commit')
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
  if(edits.filter(c=>c.image!=null||c.pdf!=null).length>35)return fail('too_large',413)
  for(const c of edits){
    const op={path:c.to,mode:'100644',type:'blob'}
    if(c.receipt!=null)op.sha=c.receipt.sha
    else if(c.image!=null||c.pdf!=null){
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
