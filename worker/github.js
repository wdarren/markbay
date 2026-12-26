// Only server code builds GitHub API paths. Never send credentials on redirects.
async function github(token,path,method='GET',payload){
  const headers={Accept:'application/vnd.github+json',Authorization:'Bearer '+token,
    'User-Agent':'Markbay/1.6.0','X-GitHub-Api-Version':'2026-03-10'}
  if(payload)headers['Content-Type']='application/json'
  const res=await fetch('https://api.github.com/'+path,{
    method,headers,redirect:'manual',body:payload?JSON.stringify(payload):undefined
  })
  if(!res.ok){
    const extra={},id=res.headers.get('x-github-request-id')
    if(id)extra.requestId=id
    await res.body?.cancel()
    if(res.status===401)throw fail('reauthentication_required',401,extra)
    if(res.status===429||res.status===403&&(res.headers.get('x-ratelimit-remaining')==='0'||res.headers.has('retry-after'))){
      extra.retryAfterMs=Math.max(1,Math.min(3600,Number(res.headers.get('retry-after'))||60))*1000
      throw fail('rate_limited',429,extra)
    }
    if(res.status===403)throw fail(method==='GET'?'tool_not_allowed':'no_push',403,extra)
    if(res.status===404)throw fail(path.includes('/branches/')?'no_branch':'no_repository',404,extra)
    if(res.status===409||res.status===422)throw fail(method==='PATCH'?'revision_changed':'invalid_commit',409,extra)
    throw fail('tool_error',502,extra)
  }
  return res.json()
}
function repoCall(session,repo,route,method,body){
  if(!repoOK(repo))throw fail('schema')
  return github(session.token,'repos/'+repo+'/'+route,method,body)
}
async function installation(session){
  // A personal instance only accepts the installation on the signed-in owner's account.
  for(let page=1;page<=10;page++){
    const data=await github(session.token,'user/installations?per_page=100&page='+page)
    if(!Array.isArray(data.installations))throw fail('unavailable',502)
    const app=data.installations.find(x=>String(x.account?.id)===session.id&&!x.suspended_at)
    if(app){
      if(!Number.isSafeInteger(app.id)||!['read','write'].includes(app.permissions?.contents))break
      return app
    }
    if(data.installations.length<100)break
  }
  throw fail('no_installation',403)
}
async function repoPage(session,app,page){
  const data=await github(session.token,'user/installations/'+app.id+'/repositories?per_page=100&page='+page)
  if(!Array.isArray(data.repositories))throw fail('unavailable',502)
  const items=data.repositories.filter(r=>repoOK(r.full_name)&&String(r.owner?.id)===session.id&&r.id&&r.permissions?.pull!==false&&!r.disabled)
    .map(r=>({id:String(r.id),repo:r.full_name,branch:r.default_branch||'main',
      visibility:r.visibility||(r.private?'private':'public'),
      canWrite:!r.archived&&app.permissions.contents==='write'&&r.permissions?.push===true}))
  return {items,more:data.repositories.length===100&&(!Number.isInteger(data.total_count)||page*100<data.total_count)}
}
async function repositories(session,offset){
  if(!Number.isSafeInteger(offset)||offset<0||offset>=2000||offset%100)return fail('schema')
  const page=await repoPage(session,await installation(session),offset/100+1)
  return reply({ok:true,items:page.items,next:page.more?offset+100:null})
}
async function metadata(session,repo,needWrite=false){
  if(repo&&!repoOK(repo))throw fail('schema')
  const app=await installation(session)
  for(let i=1;i<=20;i++){
    const {items,more}=await repoPage(session,app,i)
    const chosen=repo?items.find(r=>r.repo.toLowerCase()===repo.toLowerCase()):items[0]
    if(chosen){
      if(needWrite&&!chosen.canWrite)throw fail('no_push',403)
      return chosen
    }
    if(!more)break
  }
  throw fail('no_repository',403)
}
async function branches(session,q){
  if(!repoOK(q.repo)||!Number.isSafeInteger(q.page)||q.page<1||q.page>1000)return fail('schema')
  const r=await metadata(session,q.repo)
  const rows=await repoCall(session,r.repo,'branches?per_page=100&page='+q.page)
  if(!Array.isArray(rows))return fail('unavailable',502)
  const items=rows.filter(b=>branchOK(b.name)).map(b=>({name:b.name,protected:b.protected===true}))
  return reply({ok:true,items,next:rows.length===100?q.page+1:null})
}
async function branchHead(session,repo,branch){
  if(!branchOK(branch))throw fail('schema')
  const r=await repoCall(session,repo,'branches/'+encodeURIComponent(branch))
  if(r.name!==branch||!hex(r.commit?.sha)||!hex(r.commit?.commit?.tree?.sha))throw fail('no_branch',409)
  return {...r.commit,protected:r.protected===true}
}
async function snapshotTree(session,repo,h){
  const obj=await repoCall(session,repo,'git/trees/'+h.commit.tree.sha+'?recursive=1')
  if(obj.sha!==h.commit.tree.sha||!Array.isArray(obj.tree)||obj.truncated!==false||obj.tree.length>40000)throw fail('partial_tree',502)
  return obj
}
async function getContent(session,scope,path,sha,image){
  const route='contents/'+path.split('/').map(encodeURIComponent).join('/')+'?ref='+scope.sha
  let obj=await repoCall(session,scope.repo,route)
  if(obj.type!=='file'||obj.sha!==sha||obj.path!==path)throw fail('revision_changed',409)
  if(!Number.isSafeInteger(obj.size)||obj.size>(image?13000000:indexPath(path)?9000000:2500000))throw fail('unavailable',422)
  if(obj.encoding==='none')obj=await repoCall(session,scope.repo,'git/blobs/'+sha)
  if(obj.sha!==sha||obj.encoding!=='base64'||typeof obj.content!=='string')throw fail('unavailable',422)
  const content=obj.content.replace(/\s/g,'')
  if(content.startsWith('dmVyc2lvbiBodHRwczovL2dpdC1sZnMu'))throw fail('lfs',422)
  if(image)return content
  const bytes=Uint8Array.from(atob(content),c=>c.charCodeAt(0))
  try{return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)}
  catch{throw fail('encoding',422)}
}
