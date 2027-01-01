// Simulated GitHub at the network boundary, real Cloudflare workerd runtime.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
const origin='https://notes.example',api='https://api.github.com/'
const bindings={APP_ORIGIN:origin,GITHUB_CLIENT_ID:'example',GITHUB_OWNER_ID:'42',
  GITHUB_CLIENT_SECRET:randomUUID(),SESSION_SECRET:randomUUID()}
const token=randomUUID(),commit='a'.repeat(40),tree='b'.repeat(40)
let writable=false,tip=commit,blobs=0,commits=0,updates=0
const mock = async req=>{
  const url=new URL(req.url)
  if(req.url==='https://github.com/login/oauth/access_token'&&req.method==='POST'){
    const body=new URLSearchParams(await req.text())
    assert.equal(body.get('client_secret'),bindings.GITHUB_CLIENT_SECRET)
    return Response.json({access_token:token,expires_in:28800})
  }
  if(!req.url.startsWith(api)||req.headers.get('authorization')!=='Bearer '+token)
    return new Response('Unexpected request',{status:403})
  if(req.method!=='GET'){
    const route=url.pathname.replace('/repos/owner/notes/git/','')
    const payload=await req.json()
    if(route==='blobs'){
      assert.equal(payload.encoding,'base64')
      return Response.json({sha:(++blobs).toString(16).padStart(40,'0')})
    }
    if(route==='trees'){
      assert.equal(payload.tree.length,101)
      assert.equal(payload.tree.filter(x=>x.sha).length,100)
      return Response.json({sha:'d'.repeat(40)})
    }
    if(route==='commits'){
      assert.deepEqual(payload.parents,[commit]);commits++
      return Response.json({sha:'e'.repeat(40)})
    }
    if(route==='refs/heads/main'){
      assert.equal(payload.force,false);updates++;tip=payload.sha
      return Response.json({object:{sha:tip}})
    }
    return new Response('',{status:404})
  }
  const rows={
    '/user':{id:42},
    '/user/installations':{installations:[{id:12,account:{id:42},permissions:{contents:writable?'write':'read'}}]},
    '/user/installations/12/repositories':{repositories:[{id:1,owner:{id:42},full_name:'owner/notes',default_branch:'main',private:true,permissions:{pull:true,push:true}}]},
    '/repos/owner/notes/branches/main':{name:'main',commit:{sha:tip,commit:{tree:{sha:tree}}}},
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
  const cmap='Adobe-CNS1-UCS2.bcmap'
  const bytes=await get('/vendor/cmaps/'+cmap,{headers:{cookie:owner}})
  assert.deepEqual(Buffer.from(await bytes.arrayBuffer()),readFileSync('node_modules/pdfjs-dist/cmaps/'+cmap))
  for(const [key,file] of Object.entries({
    mermaid:'@mermaid-js/tiny/dist/mermaid.tiny.js',
    mathjax:'mathjax/es5/tex-svg.js',
    pdf:'pdfjs-dist/legacy/build/pdf.min.mjs',
    'pdf.worker':'pdfjs-dist/legacy/build/pdf.worker.min.mjs'
  })){
    const response=await get('/vendor/'+key+'.js',{headers:{cookie:owner}})
    assert.match(response.headers.get('content-type'),/^text\/javascript/)
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),readFileSync('node_modules/'+file))
  }
  console.log('PASS · workerd · Mermaid, MathJax and both PDF.js files served byte-for-byte')
  const list=await get('/api/vault/tree',{method:'POST',headers:{cookie:owner,origin,'Content-Type':'application/json'},body:'{}'})
  assert.equal(list.status,200)
  const data=await list.json()
  assert.equal(data.repo,'owner/notes');assert.equal(data.mode,'read')
  assert.equal(JSON.stringify(data).includes(token),false)
  console.log('PASS · Cloudflare workerd · OAuth redirects, secure cookies, session and read-only vault')
  writable=true
  const post=(op,body)=>get('/api/vault/'+op,{method:'POST',headers:{cookie:owner,origin,'content-type':'application/json'},body:JSON.stringify(body)})
  const session=await (await post('tree',{})).json()
  const common={ticket:session.ticket,base:commit,confirm:'owner/notes@main'}
  const files=[],item=(i,n)=>({to:'assets/shot-'+i+'.png',content:Buffer.concat([Buffer.from('iVBORw0KGgoA','base64'),Buffer.alloc(n-9,i)]).toString('base64')})
  const batch=async items=>{
    const res=await post('attachments',{...common,items})
    assert.equal(res.status,200)
    const {receipts}=await res.json()
    for(const [j,{to}] of items.entries())files.push({to,sha:null,from:null,receipt:receipts[j]})
  }
  assert.equal((await post('attachments',{...common,items:[item(1,10_000_001)]})).status,413)
  await batch([item(0,10_000_000)])
  for(let i=1;i<99;i+=8)await batch(Array.from({length:Math.min(8,99-i)},(_,j)=>item(i+j,400_000)))
  await batch([item(99,800_000)])
  assert.equal(blobs,100)
  assert.equal(files.reduce((n,f)=>n+f.receipt.size,0),50_000_000)
  const submit=changes=>post('commit',{...common,changes,message:'Local stress test'})
  await batch([item(100,800_001)])
  const extra=files.pop()
  assert.equal((await submit([...files.slice(0,-1),extra])).status,413)
  await batch([item(101,100)])
  assert.equal((await submit([...files.slice(1),extra])).status,413)
  files.pop()
  assert.equal(updates,0)
  assert.equal(commits,0)
  const done=await submit([...files,{from:null,sha:null,to:'Shots.md',text:files.map(f=>'![]('+f.to+')').join('\n\n')}])
  assert.equal(done.status,200)
  assert.equal(commits,1);assert.equal(updates,1)
  console.log('PASS · workerd · 100 files, 50,000,000 bytes including one 10 MB image, one commit and one branch update. Rejected +1 byte and +1 file.')
}finally{await mf.dispose()}
