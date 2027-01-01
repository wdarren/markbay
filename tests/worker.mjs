// Real Worker requests and an isolated Git object database. No remote credentials/network.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,rmSync,readdirSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import worker from '../dist/markbay.js'
import pkg from '../package.json' with {type:'json'}
const dir=mkdtempSync(join(tmpdir(),'markbay-test-'))
const branch='topic/notes',repo='fixture/Notes',origin='https://test.example'
const env={APP_ORIGIN:origin,GITHUB_CLIENT_ID:'app-test',GITHUB_OWNER_ID:'123',
  GITHUB_CLIENT_SECRET:randomUUID(),SESSION_SECRET:randomUUID(),DEFAULT_REPO:repo}
const git=(args,input,raw=false)=>{
  const out=execFileSync('git',['-c','user.name=Markbay Test','-c','user.email=test@example.invalid',...args],{cwd:dir,input})
  return raw?out:out.toString().trim()
}
const head=()=>git(['rev-parse',branch])
const tree=()=>git(['rev-parse',branch+'^{tree}'])
const blob=content=>git(['hash-object','-w','--stdin'],content)
const entries=(ref=branch)=>git(['ls-tree','-rz',ref]).split('\0').filter(Boolean).map(line=>{
  const [ref,path]=line.split('\t'),[mode,type,sha]=ref.split(' ')
  return {mode,type,sha,path,size:Number(git(['cat-file','-s',sha]))}
})
const githubToken=randomUUID(),baseURL='https://api.github.com/',prefix='repos/'+repo+'/'
let sessionCookie='',challenge='',failTree=false,hidden=false,race=false,account=123,level='write',guarded=false
let historyParent=null
let archived=false,canPush=true,repoID=15,truncated=false,rejected=false,large=false
const upstream=[],violations=[],originalFetch=globalThis.fetch
function dispatch(url,init){
  const {method,body,headers}=init
  if(url==='https://github.com/login/oauth/access_token'){
    assert.equal(body.get('code_verifier').length,43)
    assert.equal(body.get('redirect_uri'),origin+'/auth/callback')
    assert.equal(body.get('client_secret'),env.GITHUB_CLIENT_SECRET)
    assert.equal(createHash('sha256').update(body.get('code_verifier')).digest('base64url'),challenge)
    return {access_token:githubToken,expires_in:28800}
  }
  assert.ok(url.startsWith(baseURL));assert.equal(headers.Authorization,'Bearer '+githubToken)
  const route=url.slice(baseURL.length),a=body?JSON.parse(body):null
  upstream.push([method,route])
  if(rejected)return new Response('',{status:401})
  if(route==='user')return {id:account}
  if(route==='user/installations?per_page=100&page=1')return {installations:[
    {id:9,account:{id:234},permissions:{contents:'write'}},
    {id:5,account:{id:123},permissions:{contents:level}}]}
  if(route==='user/installations/5/repositories?per_page=100&page=1')return {repositories:[
    {id:repoID,full_name:repo,default_branch:branch,visibility:'private',owner:{id:123},archived,permissions:{pull:true,push:canPush}}]}
  assert.ok(route.startsWith(prefix))
  const path=route.slice(prefix.length)
  if(path==='branches?per_page=100&page=1')return [{name:branch,protected:guarded}]
  if(path==='branches/'+encodeURIComponent(branch))return {name:branch,protected:guarded,commit:{sha:head(),commit:{tree:{sha:tree()}}}}
  if(path==='git/trees/'+tree()+'?recursive=1')return {sha:tree(),truncated,tree:entries()}
  if(/^commits\/[0-9a-f]{40}$/.test(path)){
    const sha=path.slice(8),parent=git(['show','-s','--format=%P',sha]).split(' ')[0]
    const live=new Set(entries(sha).map(f=>f.path))
    return {sha,parents:parent?[{sha:parent}]:[],files:parent?entries(parent).filter(f=>!live.has(f.path)).map(f=>({filename:f.path,status:'removed',sha:f.sha})):[]}
  }
  if(/^git\/commits\/[0-9a-f]{40}$/.test(path)){
    const sha=path.slice(12)
    return {sha,tree:{sha:git(['rev-parse',sha+'^{tree}'])}}
  }
  if(/^git\/trees\/[0-9a-f]{40}\?recursive=1$/.test(path)){
    const sha=path.slice(10,50)
    return {sha,truncated,tree:entries(sha)}
  }
  if(path.startsWith('contents/')){
    const [p,ref]=path.slice(9).split('?ref=')
    assert.ok(ref===head()||ref===historyParent)
    const file=entries(ref).find(f=>f.path===decodeURIComponent(p))
    return {...file,type:'file',encoding:large?'none':'base64',
      content:large?'':git(['show',ref+':'+file.path],null,true).toString('base64')}
  }
  if(path.startsWith('git/blobs/')){
    const sha=path.slice(10)
    return {sha,encoding:'base64',content:git(['cat-file','blob',sha],null,true).toString('base64')}
  }
  if(path==='git/blobs')return {sha:blob(Buffer.from(a.content,a.encoding))}
  if(path==='git/trees'){
    assert.equal(a.base_tree,tree())
    if(failTree)return new Response('',{status:500})
    git(['read-tree',a.base_tree])
    for(const item of a.tree){
      const sha=item.content!=null?blob(item.content):item.sha
      if(sha)git(['update-index','--add','--cacheinfo',item.mode,sha,item.path])
      else git(['update-index','--force-remove','--',item.path])
    }
    return {sha:git(['write-tree'])}
  }
  if(path==='git/commits'){
    assert.deepEqual(a.parents,[head()])
    return {sha:git(['commit-tree',a.tree,'-p',head(),'-m',a.message])}
  }
  if(path==='git/refs/heads/'+branch){
    assert.equal(method,'PATCH');assert.equal(a.force,false)
    if(race){
      const other=git(['commit-tree',tree(),'-p',head(),'-m','other editor'])
      git(['update-ref','refs/heads/'+branch,other,head()])
      return new Response('',{status:422})
    }
    git(['update-ref','refs/heads/'+branch,a.sha,head()])
    if(hidden)return new Response('',{status:500})
    return {object:{sha:a.sha}}
  }
  throw Error('Unexpected upstream path '+path)
}
globalThis.fetch=async(url,init)=>{
  try{
    const out=dispatch(url,init)
    return out instanceof Response?out:Response.json(out)
  }catch(e){violations.push(e);throw e}
}
const send=(path,opts={},cfg=env)=>worker.fetch(new Request(origin+path,opts),cfg)
const authHeaders=()=>({cookie:sessionCookie})
const post=(op,body={},extra={})=>send('/api/vault/'+op,{method:'POST',
  headers:{origin,'content-type':'application/json',...authHeaders(),...extra},body:JSON.stringify(body)})
const json=async res=>{
  const data=await res.json()
  assert.equal(data.ok,true,JSON.stringify(data))
  return data
}
const login=async()=>{
  const first=await send('/auth/login')
  const query=new URL(first.headers.get('location')).searchParams
  const cookie=first.headers.get('set-cookie').split(';')[0]
  assert.equal(query.get('code_challenge_method'),'S256')
  challenge=query.get('code_challenge')
  const call=state=>send('/auth/callback?code=fixture&state='+state,{headers:{cookie}})
  assert.equal((await call('wrong')).headers.get('location'),'/?auth=retry')
  return call(query.get('state'))
}
try{
  git(['init','-q','-b',branch]);git(['commit','-q','--allow-empty','-m','initial']);git(['branch','main',head()])
  assert.equal((await send('/',{},{})).status,503)
  assert.match(await (await send('/')).text(),/Sign in with GitHub/)
  assert.match(await (await send('/',{headers:{'accept-language':'zh-Hant, en;q=0.7'}})).text(),/使用 GitHub 登入/)
  const zh=await send('/?lang=zh-TW&auth=retry')
  assert.match(await zh.text(),/本次授權未完成/)
  const preference=zh.headers.get('Set-Cookie').split(';')[0]
  assert.equal(preference,'__Host-markbay-language=zh-TW')
  assert.match(await (await send('/',{headers:{cookie:preference}})).text(),/使用 GitHub 登入/)
  assert.match(await (await send('/?auth=denied&lang=en',{headers:{cookie:preference}})).text(),/Only the owner/)
  assert.equal((await send('/?lang=bad')).headers.has('set-cookie'),false)
  for(const name of ['mermaid','mathjax'])assert.equal((await send('/vendor/'+name+'.js')).status,401)
  assert.equal((await post('tree')).status,401)
  account=999;assert.equal((await login()).headers.get('location'),'/?auth=denied');account=123
  const auth=await login()
  assert.equal(auth.headers.get('location'),'/')
  const set=auth.headers.getSetCookie().find(c=>c.startsWith('__Host-markbay='))
  assert.match(set,/HttpOnly/);assert.match(set,/Secure/);assert.equal(set.includes(githubToken),false)
  sessionCookie=set.split(';')[0]
  const page=await (await send('/',{headers:authHeaders()})).text()
  assert.ok(page.includes('v'+pkg.version));assert.doesNotMatch(page,/pickRead|pickWrite|id="profile"/)
  for(const file of ['/notation.js','/vendor/mathjax.js','/vendor/mermaid.js','/edit/index.html','/studio.js','/switch.js','/vendor/marked.js','/edit/frame.js','/edit/layout.js','/powerpoint.js','/pptx.js','/pptx-canvas.js','/pptx-notes.js','/powerpoint.css']){
    assert.equal((await send(file,{headers:authHeaders()})).status,200)
  }
  const cmaps='node_modules/pdfjs-dist/cmaps/'
  const names=readdirSync(cmaps).filter(name=>name.endsWith('.bcmap'))
  for(const name of names){
    const map=await send('/vendor/cmaps/'+name,{headers:authHeaders()})
    assert.deepEqual(Buffer.from(await map.arrayBuffer()),readFileSync(cmaps+name))
  }
  console.log('PASS · authenticated renderers and '+names.length+' lossless PDF character maps')
  assert.equal((await post('tree',{}, {origin:'https://other.example'})).status,403)
  assert.equal((await post('tree',{}, {cookie:sessionCookie+'x'})).status,401)
  assert.equal((await post('tree',{repo,branch,mode:'write'})).status,400)
  assert.equal((await post('tree',{repo:'other/repo',branch})).status,403)
  assert.equal((await json(await post('repos',{offset:0}))).items[0].repo,repo)
  assert.equal((await json(await post('branches',{repo,page:1}))).items[0].name,branch)
  const read=async()=>json(await post('tree',{repo,branch}))
  const baseline=await json(await post('tree'))
  assert.equal(baseline.mode,'write');assert.equal(baseline.branch,branch)
  rejected=true;assert.equal((await post('tree')).status,401);rejected=false
  truncated=true;assert.equal((await post('tree')).status,502);truncated=false
  const note='測試 資料/筆記.md',image='測試 資料/assets/筆記20261010-120000.png'
  const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
  const text='\uFEFF# 初稿\r\n\r\n![](assets/筆記20261010-120000.png)\r\n'
  const add=(to,fields)=>({from:null,sha:null,to,...fields})
  const make=(state,changes)=>({base:state.sha,ticket:state.ticket,changes,confirm:repo+'@'+branch,message:'Add note and picture'})
  const body=make(baseline,[add(note,{text}),add(image,{image:png}),add('新目錄/.gitkeep',{text:''})])
  const commit=payload=>post('commit',payload)
  level='read'
  const ro=await read()
  assert.equal(ro.mode,'read')
  assert.equal((await commit({...body,ticket:ro.ticket})).status,403)
  assert.equal((await commit(body)).status,403)
  level='write';canPush=false;assert.equal((await read()).mode,'read');canPush=true
  archived=true;assert.equal((await read()).mode,'read');archived=false
  guarded=true;assert.equal((await read()).mode,'read');assert.equal((await commit(body)).status,403);guarded=false
  assert.equal((await commit({...body,ticket:{...ro.ticket,body:baseline.ticket.body}})).status,403)
  assert.equal((await commit({...body,confirm:repo+'@main'})).status,400)
  repoID++;assert.equal((await commit(body)).status,409);repoID--
  for(const to of ['.github/workflows/deploy.md','../escape.md','img.svg','app.js','note.exe'])
    assert.equal((await commit(make(baseline,[add(to,{text:'x'})]))).status,400)
  assert.equal(upstream.some(([method])=>method!=='GET'),false)
  failTree=true;assert.equal((await commit(body)).status,502);assert.equal(head(),baseline.sha);failTree=false
  const result=await json(await commit(body))
  assert.equal(result.sha,head());assert.equal(git(['rev-list','--count',branch]),'2')
  assert.equal((await commit(body)).status,409)
  const next=await read(),file=next.files.find(f=>f.path===note),pic=next.files.find(f=>f.path===image)
  const get=f=>post('file',{ticket:next.ticket,path:f.path,sha:f.sha})
  assert.equal((await json(await get(file))).text,text)
  large=true;assert.equal((await json(await get(file))).text,text);large=false
  assert.equal(Buffer.from(await (await get(pic)).arrayBuffer()).toString('base64'),png)
  assert.ok(next.files.some(f=>f.kind==='dir'&&f.path==='新目錄'))
  hidden=true
  await json(await commit(make(next,[{from:note,to:'改名.md',sha:file.sha,text:'[[筆記]]'}, {from:image,to:null,sha:pic.sha}])))
  assert.equal(git(['show',branch+':改名.md']),'[[筆記]]')
  assert.equal(entries().length,2)
  hidden=false
  const changed=await read()
  const meta='.markbay/index.json',search='.markbay/search-index.json'
  const linkText=JSON.stringify({version:1,type:'links',updated:new Date().toISOString(),files:[]})
  const words=linkText.replace('links','search')
  for(const op of [add('.markbay/settings.json',{text:linkText}),add(meta,{text:'broken'}),add(meta,{text:words})]){
    assert.equal((await commit(make(changed,[op]))).status,400)
  }
  await json(await commit(make(changed,[add(meta,{text:linkText}),add(search,{text:words})])))
  const indexed=await read()
  assert.equal(indexed.indexes.length,2)
  assert.equal(indexed.files.some(f=>f.path.startsWith('.markbay/')),false)
  const saved=indexed.indexes.find(f=>f.path===meta)
  const indexRead=await json(await post('file',{ticket:indexed.ticket,path:meta,sha:saved.sha}))
  assert.equal(indexRead.text,linkText)
  assert.equal((await post('file',{ticket:indexed.ticket,path:'.markbay/secret.json',sha:saved.sha})).status,400)
  for(const to of [null,search,'note.md']){
    assert.equal((await commit(make(indexed,[{from:meta,sha:saved.sha,to}]))).status,400)
  }
  const editIndex=indexed.indexes.map(({path,sha})=>({from:path,to:path,sha,text:(path===meta?linkText:words)+'\n'}))
  const joint=await json(await commit(make(indexed,[...editIndex,add('合併測試.md',{text}),add(image,{image:png})])))
  assert.equal(git(['rev-parse',joint.sha+'^']),indexed.sha)
  assert.equal(git(['show',joint.sha+':'+meta],null,true).toString(),linkText+'\n')
  assert.equal(git(['show',joint.sha+':合併測試.md'],null,true).toString(),text)
  assert.equal(git(['show',joint.sha+':'+image],null,true).toString('base64'),png)
  const paper='assets/test.pdf',pdf=Buffer.from('%PDF-1.5\n%%EOF').toString('base64')
  const checkpoint=await read()
  assert.equal((await commit(make(checkpoint,[add('assets/source.pptx',{pptx:'UEsDBA=='})]))).status,400)
  for(const bad of [add(paper,{pdf:png}),add('photo.png',{pdf}),add(paper,{pdf,text:'mixed'})]){
    assert.equal((await commit(make(checkpoint,[bad]))).status,422)
  }
  await json(await commit(make(checkpoint,[add(paper,{pdf})])))
  const state=await read(),doc=state.files.find(f=>f.path===paper)
  const download=await post('file',{path:paper,sha:doc.sha,ticket:state.ticket})
  assert.equal(download.headers.get('Content-Type'),'application/pdf')
  assert.equal(Buffer.from(await download.arrayBuffer()).toString('base64'),pdf)
  assert.equal((await post('file',{path:paper,sha:'d'.repeat(40),ticket:state.ticket})).status,409)
  console.log('PASS · staged PDF, binary response, MIME, mixed types and revision guard')
  const upload=(items,extra={})=>post('attachments',{ticket:state.ticket,base:state.sha,confirm:repo+'@'+branch,items,...extra})
  const target='assets/new.png',item={to:target,content:png}
  assert.equal((await upload([item],{ticket:ro.ticket})).status,403)
  assert.equal((await upload([item],{confirm:repo+'@wrong'})).status,400)
  guarded=true;assert.equal((await upload([item])).status,403);guarded=false
  assert.equal((await upload([item,{to:'assets/wrong.pptx',content:png}])).status,422)
  assert.equal((await upload([{to:'../outside.png',content:png}])).status,422)
  assert.equal((await upload(Array(9).fill(item))).status,400)
  assert.equal((await upload([item],{base:'c'.repeat(40)})).status,400)
  const {receipts:[receipt]}=await json(await upload([item]))
  assert.equal(receipt.size,Buffer.from(png,'base64').length)
  assert.equal(head(),state.sha)
  for(const bad of [
    add(target,{receipt:{...receipt,size:1}}),add(target,{receipt:{...receipt,sha:'1'.repeat(40)}}),
    add('assets/wrong.png',{receipt}),add(target,{receipt,image:png}),add(target,{receipt,text:'x'})
  ])assert.ok((await commit(make(state,[bad]))).status>=400)
  assert.equal(head(),state.sha)
  const second='assets/second.pdf'
  const {receipts:[other]}=await json(await upload([{to:second,content:pdf}]))
  const batch=make(state,[add(target,{receipt}),add(second,{receipt:other}),add('book.md',{text:'![]('+target+')'})])
  failTree=true;assert.equal((await commit(batch)).status,502);failTree=false
  assert.equal(head(),state.sha)
  const savedBatch=await json(await commit(batch))
  assert.equal(git(['rev-parse',savedBatch.sha+'^']),state.sha)
  assert.equal(git(['show',savedBatch.sha+':'+target],null,true).toString('base64'),png)
  assert.equal(git(['show',savedBatch.sha+':'+second],null,true).toString('base64'),pdf)
  assert.equal((await upload([item])).status,409)
  console.log('PASS · scoped attachment batches, protected branch, type, path, size, stale parent, interrupted push, one local Git commit')
  historyParent=head()
  git(['read-tree',historyParent])
  git(['update-index','--force-remove','book.md'])
  const deletion=git(['commit-tree',git(['write-tree']),'-p',historyParent,'-m','remove note only'])
  git(['update-ref','refs/heads/'+branch,deletion])
  const snap=await read(),history=cursor=>post('history',{ticket:snap.ticket,cursor})
  const historyResult=await json(await history(null))
  assert.equal(historyResult.history[0].notes[0].path,'book.md')
  assert.equal(historyResult.history[0].notes[0].text,'![]('+target+')')
  assert.ok(historyResult.history[0].files.some(f=>f.path===target&&f.sha===receipt.sha))
  assert.ok(historyResult.next)
  assert.equal((await history(snap.ticket)).status,403)
  assert.equal((await post('history',{ticket:state.ticket,cursor:historyResult.next})).status,403)
  assert.equal((await post('file',{ticket:historyResult.next,path:'book.md',sha:historyResult.history[0].notes[0].sha})).status,403)
  assert.equal((await post('history',{ticket:snap.ticket,cursor:null,sha:historyParent})).status,400)
  truncated=true;assert.equal((await history(null)).status,502);truncated=false
  assert.equal(head(),deletion)
  console.log('PASS deleted-note lookup in local Git history, signed snapshot scope, partial tree refusal and read isolation')
  race=true
  assert.equal((await commit(make(await read(),[add('競爭.md',{text})]))).status,409)
  assert.equal(git(['log','-1','--pretty=%s']),'other editor')
  assert.equal(git(['rev-parse','main']),baseline.sha)
  const logout=await send('/auth/logout',{method:'POST',headers:{...authHeaders(),origin}})
  assert.ok(logout.headers.getSetCookie().every(c=>c.includes('Max-Age=0')))
  console.log('PASS · GitHub App login, PKCE, owner, automatic permissions, HTML, media, single Git commit, index-only and joint commits, restricted paths, protected branch, failed push, conflict, logout')
}finally{
  globalThis.fetch=originalFetch
  rmSync(dir,{recursive:true,force:true})
  if(violations.length)throw violations[0]
}
