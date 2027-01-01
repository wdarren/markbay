const hex=s=>typeof s==='string'&&/^[0-9a-f]{40}$/.test(s)
const isText=p=>/\.md$/i.test(p)
const isImage=p=>/\.(?:png|jpe?g|gif|webp)$/i.test(p)
const isPDF=p=>/\.pdf$/i.test(p)
const isDocument=p=>/\.(?:pdf|xlsx?|docx?|pptx?)$/i.test(p)
const indexPath=p=>p==='.markbay/index.json'||p==='.markbay/search-index.json'
const pathOK=p=>typeof p==='string'&&p.length>0&&p.length<1800&&!/[\\\u0000-\u001f\u007f]|%(?:00|25|2e|2f|5c)/i.test(p)&&p.split('/').every(x=>x&&x[0]!=='.'&&!x.startsWith(' ')&&!x.endsWith(' '))
const baseHeaders={'Cache-Control':'private, no-store, max-age=0','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','Permissions-Policy':'camera=(), microphone=(), geolocation=()'}
function reply(data,status=200){return Response.json(data,{status,headers:baseHeaders})}
function fail(code,status=400,extra={}){return reply({ok:false,code,...extra},status)}
function decodeBytes(encoded){
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(encoded)
  const decoded=atob(encoded),data=new Uint8Array(decoded.length)
  for(let i=0;i<data.length;i++)data[i]=decoded.charCodeAt(i)
  return data
}
function staticPage(path){
  if(path==='/')path='/index.html'
  if(!Object.hasOwn(ASSETS,path))return fail('missing',404)
  const asset=ASSETS[path]
  const body=asset.gzip?new Response(decodeBytes(asset.gzip)).body.pipeThrough(new DecompressionStream('gzip')):asset
  if(path.endsWith('.bcmap'))return new Response(body,{headers:{...baseHeaders,'Content-Type':'application/octet-stream'}})
  const type={html:'text/html',css:'text/css',js:'text/javascript',svg:'image/svg+xml',txt:'text/plain'}[path.split('.').at(-1)]
  const csp="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self'; font-src 'self' blob: data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'self' https://www.youtube-nocookie.com; frame-ancestors 'self'"
  return new Response(body,{headers:{...baseHeaders,'Content-Type':type+';charset=utf-8','Content-Security-Policy':path==='/download.js'?"default-src 'none'; connect-src https:":csp}})
}

async function list(session,env,query){
  const initial=keysOf(query)===''
  if(!initial&&(!repoOK(query.repo)||!branchOK(query.branch)))return fail('schema')
  const meta=await metadata(session,initial?env.DEFAULT_REPO||'':query.repo)
  const repo=meta.repo,branch=initial?meta.branch:query.branch
  const head=await branchHead(session,repo,branch)
  const obj=await snapshotTree(session,repo,head)
  const mode=meta.canWrite&&!head.protected?'write':'read'
  const files=[],indexes=[]
  for(const f of obj.tree){
    if(f.type==='blob'&&f.mode==='100644'&&indexPath(f.path)&&hex(f.sha)){
      indexes.push({path:f.path,sha:f.sha,size:f.size})
      continue
    }
    if(f.type==='blob'&&keepPath(f.path)&&hex(f.sha)){
      files.push({path:f.path.slice(0,-9),sha:f.sha,size:0,kind:'dir'})
      continue
    }
    if(f.type!=='blob'||!['100644','100755'].includes(f.mode)||!pathOK(f.path)||!hex(f.sha)||!Number.isSafeInteger(f.size)||f.size<0)continue
    const kind=isText(f.path)?'note':isImage(f.path)?'image':isDocument(f.path)?'file':null
    if(kind)files.push({path:f.path,sha:f.sha,size:f.size,kind})
  }
  const selection={repo,branch,mode,sha:head.sha,repoId:String(meta.id),visibility:meta.visibility}
  const ticket=await signScope(env,session.sid,selection)
  return reply({ok:true,...selection,files,indexes,ticket,canWrite:mode==='write',protected:head.protected})
}
async function file(session,q,scope){
  if(!hex(q.sha)||!indexPath(q.path)&&(!pathOK(q.path)||!isText(q.path)&&!isImage(q.path)&&!isPDF(q.path)))return fail('invalid_path')
  const image=isImage(q.path),pdf=isPDF(q.path)
  const encoded=await getContent(session,scope,q.path,q.sha,image||pdf)
  if(!image&&!pdf)return reply({ok:true,text:encoded})
  const type=pdf?(/^JVBERi0/.test(encoded)?'application/pdf':null):/^iVBORw0KGgo/.test(encoded)?'image/png':/^\/9j\//.test(encoded)?'image/jpeg':/^R0lGOD/.test(encoded)?'image/gif':/^UklGR/.test(encoded)?'image/webp':null
  if(!type||encoded.length%4!==0||/[^a-zA-Z0-9+/=]/.test(encoded))return fail('invalid_image',422)
  return new Response(decodeBytes(encoded),{headers:{...baseHeaders,'Content-Type':type}})
}
function sameOrigin(req,url){
  const site=req.headers.get('sec-fetch-site')
  return req.headers.get('origin')===url.origin&&(!site||site==='same-origin')
}
async function readRequest(req,limit){
  if(req.headers.get('content-type')?.split(';')[0]!=='application/json')throw fail('json',415)
  if(Number(req.headers.get('content-length'))>limit)throw fail('too_large',413)
  const stream=req.body?.getReader()
  if(!stream)throw fail('json')
  let total=0,raw=''
  const decoder=new TextDecoder()
  for(;;){
    const {done,value}=await stream.read()
    if(done)break
    total+=value.byteLength
    if(total>limit){await stream.cancel();throw fail('too_large',413)}
    raw+=decoder.decode(value,{stream:true})
  }
  try{return JSON.parse(raw+decoder.decode())}catch{throw fail('json')}
}
async function handle(req,env){
  const url=new URL(req.url),path=url.pathname,method=req.method
  if(!configured(env))return gate(req,'',503)
  if(url.origin!==env.APP_ORIGIN)return fail('origin',403)
  if(path==='/auth/login'&&method==='GET')return beginLogin(env)
  if(path===callbackPath&&method==='GET')return finishLogin(req,env,url)
  if(path==='/auth/logout'&&method==='POST'){
    if(!sameOrigin(req,url))return fail('origin',403)
    const res=reply({ok:true})
    res.headers.append('Set-Cookie',cookie(loginKey,'',0))
    res.headers.append('Set-Cookie',cookie(flowKey,'',0))
    return res
  }
  const session=await readCookie(req,env,loginKey)
  if(!session?.token||!session.sid||session.id!==env.GITHUB_OWNER_ID){
    if(method==='GET'&&(path==='/'||path==='/index.html')){
      const auth=url.searchParams.get('auth')
      return gate(req,auth)
    }
    return fail('reauthentication_required',401)
  }
  if(!path.startsWith('/api/'))return method==='GET'?staticPage(path):fail('method',405)
  if(method!=='POST')return fail('method',405)
  if(!sameOrigin(req,url))return fail('origin',403)
  if(!/^\/api\/vault\/(repos|branches|tree|file|history|attachments|commit)$/.test(path)||url.search)return fail('not_found',404)
  const op=path.split('/').pop()
  const q=await readRequest(req,op==='commit'?20000000:op==='attachments'?13500000:8192)
  if(!q||typeof q!=='object'||Array.isArray(q))return fail('schema')
  const keys=keysOf(q)
  if(op==='repos'&&keys==='offset')return repositories(session,q.offset)
  if(op==='branches'&&keys==='page,repo')return branches(session,q)
  if(op==='tree'&&(keys===''||keys==='branch,repo'))return list(session,env,q)
  if(op==='file'||op==='history'||op==='commit'||op==='attachments'){
    const scope=await checkScope(env,session.sid,q.ticket)
    if(!scope)return fail('expired',403)
    if(op==='file'&&keys==='path,sha,ticket')return file(session,q,scope)
    if(op==='history'&&keys==='cursor,ticket')return deletionHistory(session,env,scope,q.cursor)
    if(op!=='file'&&scope.mode!=='write')return fail('read_only',403)
    if(op==='attachments'&&keys==='base,confirm,items,ticket')return uploadAttachments(session,q,scope,env)
    if(op==='commit'&&keys==='base,changes,confirm,message,ticket')return submit(session,q,scope,env)
  }
  return fail('schema')
}
export default {
  async fetch(req,env){
    try{return await handle(req,env)}
    catch(err){return err instanceof Response?err:fail('upstream_error',502)}
  }
}
