// Simulated GitHub at the network boundary, real Cloudflare workerd runtime.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
const origin='https://notes.example',api='https://api.github.com/'
const bindings={APP_ORIGIN:origin,GITHUB_CLIENT_ID:'example',GITHUB_OWNER_ID:'42',
  GITHUB_CLIENT_SECRET:randomUUID(),SESSION_SECRET:randomUUID()}
const token=randomUUID(),commit='a'.repeat(40),tree='b'.repeat(40)
const mock = async req=>{
  const url=new URL(req.url)
  if(req.url==='https://github.com/login/oauth/access_token'&&req.method==='POST'){
    const body=new URLSearchParams(await req.text())
    assert.equal(body.get('client_secret'),bindings.GITHUB_CLIENT_SECRET)
    return Response.json({access_token:token,expires_in:28800})
  }
  if(!req.url.startsWith(api)||req.method!=='GET'||req.headers.get('authorization')!=='Bearer '+token)
    return new Response('Unexpected request',{status:403})
  const rows={
    '/user':{id:42},
    '/user/installations':{installations:[{id:12,account:{id:42},permissions:{contents:'read'}}]},
    '/user/installations/12/repositories':{repositories:[{id:1,owner:{id:42},full_name:'owner/notes',default_branch:'main',private:true,permissions:{pull:true,push:true}}]},
    '/repos/owner/notes/branches/main':{name:'main',commit:{sha:commit,commit:{tree:{sha:tree}}}},
    ['/repos/owner/notes/git/trees/'+tree]:{sha:tree,truncated:false,tree:[]}
  }
  return Object.hasOwn(rows,url.pathname)?Response.json(rows[url.pathname]):new Response('',{status:404})
}
const mf=new Miniflare(convertV4MiniflareOptions({modules:true,scriptPath:'dist/markbay.js',compatibilityDate:'2026-03-01',bindings,outboundService:mock}))
try{
  const get=(path,options={})=>mf.dispatchFetch(origin+path,{...options,redirect:'manual'})
  const start=await get('/auth/login')
  assert.equal(start.status,303)
  const cookie=start.headers.get('set-cookie').split(';')[0]
  const state=new URL(start.headers.get('location')).searchParams.get('state')
  const confirm=await get('/auth/callback?code=example&state='+state,{headers:{cookie}})
  assert.equal(confirm.headers.get('location'),'/')
  const owner=confirm.headers.getSetCookie().find(v=>v.startsWith('__Host-markbay=')).split(';')[0]
  const home=await get('/',{headers:{cookie:owner}})
  assert.match(await home.text(),/id="sidebar"/)
  const list=await get('/api/vault/tree',{method:'POST',headers:{cookie:owner,origin,'Content-Type':'application/json'},body:'{}'})
  assert.equal(list.status,200)
  const data=await list.json()
  assert.equal(data.repo,'owner/notes');assert.equal(data.mode,'read')
  assert.equal(JSON.stringify(data).includes(token),false)
  console.log('PASS · Cloudflare workerd · OAuth redirects, secure cookies, session and read-only vault')
}finally{await mf.dispose()}
