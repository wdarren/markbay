// Chromium regression for an attachment read that never settles. All requests
// are intercepted and the only uploaded content is the fixture below.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
const {chromium}=createRequire(import.meta.url)('playwright-core')
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
const assets=JSON.parse(readFileSync('dist/markbay.js','utf8').split('const ASSETS = ')[1].split(';\n\n// worker/auth.js')[0])
const errors=[]
async function fixture(locale='zh-TW',count=7){
  const page=await browser.newPage({locale,viewport:{width:980,height:720}})
  page.setDefaultTimeout(10000)
  page.on('pageerror',e=>errors.push(e.message))
  const requests=[],commits=[],head='a'.repeat(40),next='b'.repeat(40)
  let published=false
  await page.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url()),path=u.pathname==='/'?'/index.html':u.pathname
    if(u.hostname!=='test.example'){errors.push('unexpected origin');return route.abort()}
    if(req.method()!=='POST')return route.fulfill({body:assets[path],contentType:path.endsWith('.html')?'text/html;charset=utf-8':path.endsWith('.js')?'text/javascript;charset=utf-8':'text/css'})
    const data=req.postDataJSON()
    if(path.endsWith('/tree'))return route.fulfill({json:{ok:true,sha:published?next:head,repo:'demo/notes',repoId:'7',mode:'write',ticket:{},branch:'main',files:[]}})
    if(path.endsWith('/attachments')){
      requests.push(data.items)
      const receipts=data.items.map((item,i)=>({size:Buffer.from(item.content,'base64').length,sha:(i+1).toString(16).repeat(40),proof:'x'.repeat(43)}))
      return route.fulfill({json:{ok:true,receipts}})
    }
    assert.ok(path.endsWith('/commit'))
    commits.push(data);published=true
    return route.fulfill({json:{ok:true,sha:next}})
  })
  await page.goto('https://test.example/')
  await page.waitForFunction(()=>work&&!updating&&indexSession.ready)
  await page.evaluate(n=>{
    const note=work.create('Trip.md','note'),lines=[]
    for(let i=0;i<n;i++){
      const path='assets/slide-'+i+'.png'
      const bytes=new Uint8Array(60000+i).fill(i+1)
      const blob=new Blob([bytes],{type:'image/png'})
      work.create(path,'image',blob)
      lines.push('![]('+path+')')
    }
    work.update(note,lines.join('\n'));sync()
    const timer=window.setTimeout.bind(window),reader=FileReader.prototype.readAsArrayBuffer
    const readResponse=Response.prototype.arrayBuffer,send=window.fetch
    const cfg=window.cfg={reads:0,alternates:0,posts:[],slow:0}
    // Shorten only the deadlines being tested. Never wait for wall-clock timeouts.
    window.setTimeout=(fn,ms,...args)=>{
      const primaryStall=cfg.read==='stall'&&cfg.reads===cfg.alternates
      const shorten=cfg.slow&&ms===cfg.slow&&(ms!==10000||primaryStall||cfg.alt==='stall')
      return timer(fn,shorten?100:ms,...args)
    }
    FileReader.prototype.readAsArrayBuffer=function(blob){
      cfg.reads++
      if(cfg.read==='stall')return
      if(cfg.read==='error')throw Error('unreadable')
      return reader.call(this,blob)
    }
    Blob.prototype.arrayBuffer=()=>new Promise(()=>{})
    Response.prototype.arrayBuffer=function(){
      cfg.alternates++
      if(cfg.alt==='stall')return new Promise(resolve=>{cfg.finish=resolve})
      if(cfg.alt==='short')return Promise.resolve(new ArrayBuffer(1))
      return readResponse.call(this)
    }
    window.fetch=(url,opts)=>{
      const op=String(url).split('/').pop()
      cfg.posts.push(op)
      if(cfg.hold===op&&(!cfg.batch||cfg.posts.filter(x=>x===op).length===cfg.batch)){
        cfg.requestSignal=opts.signal
        return new Promise(resolve=>{cfg.finish=()=>resolve(Response.json({ok:true,sha:'b'.repeat(40)}))})
      }
      return send(url,opts)
    }
  },count)
  const start=async (settings={},include=true)=>{
    await page.evaluate(options=>Object.assign(cfg,options),settings)
    await page.evaluate(()=>{message='Fixture';confirmPush()})
    if(!include)await page.locator('#panel .scanCheck input').uncheck()
    await page.locator('#panel .actions .primary').click()
  }
  const state=()=>page.evaluate(()=>[working,!!pendingHead,work.dirty.length,message,controller.signal.aborted])
  return {page,requests,commits,start,state}
}
try{
  {
    const {page,start,state,requests,commits}=await fixture()
    // Exercise chunked encoding used by browsers without Uint8Array.toBase64.
    await page.evaluate(()=>{Uint8Array.prototype.toBase64=undefined})
    await start({read:'stall',slow:10000})
    await page.waitForFunction(()=>!working&&!updating)
    assert.equal(await page.locator('#dirtyN').textContent(),'0',await page.locator('#panelBody').textContent())
    assert.equal(requests.length,1);assert.equal(commits.length,1)
    assert.deepEqual(await page.evaluate(()=>[cfg.reads,cfg.alternates]),[7,7])
    const index=JSON.parse(commits[0].changes.find(c=>c.to==='.markbay/index.json').text)
    for(const [i,item] of requests[0].entries()){
      assert.deepEqual(Buffer.from(item.content,'base64'),Buffer.alloc(60000+i,i+1))
      assert.equal(index.files.find(f=>f.path===item.to).sha,(i+1).toString(16).repeat(40))
    }
    assert.deepEqual(await state(),[false,false,0,'',false])
    await page.close()
    console.log('PASS · seven stalled reads, alternate bytes match, indexes use receipts, one confirmed commit')
  }
  {
    const {page,start,state,requests,commits}=await fixture('en-US')
    await page.setViewportSize({width:390,height:780})
    await start({read:'error',alt:'stall',slow:10000},false)
    await page.locator('#panelBody .error').waitFor()
    assert.match(await page.locator('#panelBody').innerText(),/slide-0.png.*timed out/)
    assert.deepEqual(await state(),[false,false,8,'Fixture',false])
    await start({read:'error',alt:'short'},false)
    await page.locator('#panelBody .error').waitFor()
    assert.match(await page.locator('#panelBody').innerText(),/Could not read.*slide-0.png/)
    await start({alt:'stall',slow:0},false)
    await page.getByText('Trying another way to read attachment 1 of 7').waitFor()
    assert.ok(await page.locator('#panel').evaluate(n=>n.scrollWidth<=n.clientWidth))
    await page.getByRole('button',{name:'Cancel commit'}).click()
    await page.evaluate(()=>cfg.finish(new ArrayBuffer(60000)))
    assert.deepEqual(await state(),[false,false,8,'Fixture',false])
    assert.equal(requests.length+commits.length,0)
    await start({read:'error',alt:''},false)
    await page.waitForFunction(()=>!working&&!updating)
    assert.equal(await page.locator('#dirtyN').textContent(),'0',await page.locator('#panelBody').textContent())
    assert.equal(requests.length,1);assert.equal(commits[0].changes.length,8)
    await page.close()
    console.log('PASS · no-index failures, truncated reads, narrow layout, cancellation, late completion and retry')
  }
  {
    const {page,start,state,commits}=await fixture('zh-TW',9)
    await start({read:'stall'})
    await page.getByText('正在讀取附件 1 / 9').waitFor()
    await page.getByRole('button',{name:'取消提交'}).click()
    assert.deepEqual(await state(),[false,false,10,'Fixture',false])
    assert.deepEqual(await page.evaluate(()=>[cfg.alternates,cfg.posts]),[0,[]])
    await start({read:'',hold:'attachments',batch:2})
    await page.getByText('正在傳送附件 9 / 9').waitFor()
    await page.getByText('已傳送 8 / 9').waitFor()
    await page.getByRole('button',{name:'取消提交'}).click()
    assert.equal(await page.evaluate(()=>cfg.requestSignal.aborted),true)
    await page.evaluate(()=>cfg.finish())
    assert.deepEqual(await state(),[false,false,10,'Fixture',false])
    await start({slow:120000,batch:0})
    await page.getByText('傳送附件逾時。請檢查連線後再試。').waitFor()
    assert.deepEqual(await page.evaluate(()=>cfg.posts),['attachments','attachments','attachments'])
    assert.equal(commits.length,0)
    await page.close()
    console.log('PASS · cancel before fallback or between batches, upload timeout never commits')
  }
  {
    const {page,start,state}=await fixture('zh-TW',0)
    await page.evaluate(()=>{cfg.pack=indexSession.pack;indexSession.pack=()=>new Promise(()=>{})})
    await start({slow:120000})
    await page.getByText(/準備索引逾時/).waitFor()
    await start({slow:0})
    await page.getByRole('button',{name:'取消提交'}).click()
    await page.evaluate(()=>{indexSession.pack=cfg.pack})
    assert.deepEqual(await state(),[false,false,1,'Fixture',false])
    await start({hold:'commit'})
    await page.getByRole('button',{name:'停止等待'}).click()
    assert.deepEqual(await state(),[false,true,1,'Fixture',false])
    await page.evaluate(()=>cfg.finish())
    await page.getByRole('button',{name:'查看變更'}).click()
    assert.equal(await page.getByRole('button',{name:'提交並推送',exact:true}).isDisabled(),true)
    await page.evaluate(()=>Object.assign(cfg,{slow:30000,hold:'tree'}))
    await page.getByRole('button',{name:'確認上次提交結果'}).click()
    await page.getByText('核對分支逾時，請稍後再確認。').waitFor()
    assert.deepEqual(await state(),[false,true,1,'Fixture',false])
    await page.evaluate(()=>{cfg.hold='commit';changesPanel()})
    await page.getByRole('button',{name:'確認上次提交結果'}).click()
    await page.waitForFunction(()=>!updating&&!pendingHead)
    await start({slow:120000})
    await page.getByText('等待 GitHub 回應逾時。').waitFor()
    assert.deepEqual(await state(),[false,true,1,'Fixture',false])
    assert.deepEqual(await page.evaluate(()=>cfg.posts),['commit','tree','tree','commit'])
    await page.close()
    console.log('PASS · cancel/timeout indexing, stop waiting, uncertain outcome requires a branch check')
  }
  {
    const {page}=await fixture('en-US',0)
    await page.evaluate(()=>{work.reset();sync();cfg.hold='commit';indexPanel()})
    await page.getByRole('button',{name:'Commit index only'}).click()
    await page.getByRole('button',{name:'Confirm commit and push'}).click()
    await page.getByRole('button',{name:'Stop waiting'}).click()
    await page.click('#dismiss')
    await page.click('#indexStatus')
    await page.getByRole('button',{name:'Check last commit'}).click()
    await page.waitForFunction(()=>!updating&&!pendingHead)
    assert.deepEqual(await page.evaluate(()=>cfg.posts),['commit','tree'])
    await page.close()
    console.log('PASS · index-only requests offer a branch check after stopping the wait')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
