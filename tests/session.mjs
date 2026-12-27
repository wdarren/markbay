// Drive the built workspace in Chromium. No real notes, GitHub requests or credentials.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
const {chromium}=createRequire(import.meta.url)('playwright-core')
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
const assets=JSON.parse(readFileSync('dist/markbay.js','utf8').split('const ASSETS = ')[1].split(';\n\n// worker/auth.js')[0])
const errors=[],base='a'.repeat(40),commit='b'.repeat(40)
const button=(p,name)=>p.getByRole('button',{name,exact:true})
const guarded=p=>p.evaluate(()=>!window.dispatchEvent(new Event('beforeunload',{cancelable:true})))
async function fixture(locale='en-US'){
  const context=await browser.newContext({locale,viewport:{width:1150,height:780}})
  const page=await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',e=>errors.push(e.message))
  const state={posts:[],head:base,signedOut:false}
  await page.clock.install()
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url())
    assert.equal(url.hostname,'test.example')
    const path=url.pathname==='/'?'/index.html':url.pathname
    if(req.method()!=='POST'){
      if(state.signedOut)return route.fulfill({contentType:'text/html',body:'<p>Signed out</p>'})
      const type=path.endsWith('.html')?'text/html':path.endsWith('.js')?'text/javascript':'text/css'
      return route.fulfill({body:assets[path],contentType:type+';charset=utf-8'})
    }
    const op=path.split('/').at(-1)
    state.posts.push(op)
    if(op==='logout'){state.signedOut=true;return route.fulfill({json:{ok:true}})}
    if(op==='tree'){
      if(state.head===commit&&state.hold)await state.hold
      const sha=state.stale?base:state.head
      return route.fulfill({json:{ok:true,repo:'demo/notes',repoId:'1',visibility:'private',branch:'main',mode:'write',ticket:{},sha,
        files:[{kind:'note',path:'Class.md',sha,size:10}]}})
    }
    if(op==='file')return route.fulfill({json:{ok:true,text:state.text||'# Lesson'}})
    assert.equal(op,'commit')
    if(state.reject)return route.fulfill({status:401,json:{ok:false,code:'reauthentication_required'}})
    state.text=req.postDataJSON().changes[0].text
    state.head=commit
    return route.fulfill({json:{ok:true,sha:commit}})
  })
  await page.goto('https://test.example/')
  await page.waitForFunction(()=>work&&!updating&&indexSession.ready)
  await page.evaluate(()=>go('Class.md'))
  const write=async()=>{
    await page.click('#edit')
    const editor=page.frameLocator('#editorSlot iframe')
    await editor.locator('#code').click()
    await editor.locator('#src').fill('Private lesson draft')
    await page.waitForFunction(()=>work.dirty.length===1)
  }
  const exit=async(name='End session')=>{
    await page.click('#menu')
    await button(page,name).click()
  }
  const submit=async(signOut=false)=>{
    await exit(signOut?'Sign out of Markbay':'End session')
    await button(page,signOut?'Commit and sign out':'Commit and leave').click()
    await page.fill('#commitMessage','Lesson')
    await button(page,'Commit and push').click()
    assert.match(await page.locator('#panelBody').innerText(),signOut?/will sign you out/:/will end this session/)
    await button(page,'Confirm commit and push').click()
  }
  return {page,state,write,exit,submit}
}
try{
  {
    const {page,state,write,exit}=await fixture('zh-TW')
    assert.equal(await guarded(page),false)
    const initial=state.posts.slice()
    await page.clock.fastForward('12:00:00')
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
    assert.equal(await page.locator('.noteBody h1').innerText(),'Lesson')
    await write()
    await page.evaluate(()=>{
      work.create('assets/one.png','image',new Blob(['fixture']))
      work.create('assets/unused.png','image',new Blob(['unused']))
      work.create('assets/book.pdf','file',new Blob(['pdf']))
      work.create('Notes','dir')
      work.update(work.notes[0],work.notes[0].text+'\n![](assets/one.png)')
      sync()
    })
    await page.clock.fastForward('24:00:00')
    assert.deepEqual(state.posts,initial)
    assert.match(await page.title(),/^● /)
    assert.equal(await guarded(page),true)
    assert.deepEqual(await page.evaluate(async()=>[Object.keys(localStorage),Object.keys(sessionStorage),await indexedDB.databases()]),[[],[],[]])
    const dialog=page.waitForEvent('dialog')
    await page.close({runBeforeUnload:true})
    const prompt=await dialog
    assert.equal(prompt.type(),'beforeunload')
    await prompt.dismiss()
    const reloadWarning=page.waitForEvent('dialog')
    await page.evaluate(()=>{setTimeout(()=>location.reload(),0)})
    const reloadPrompt=await reloadWarning
    assert.equal(reloadPrompt.type(),'beforeunload')
    await reloadPrompt.dismiss()
    await page.setViewportSize({width:375,height:800})
    await exit('結束工作階段')
    assert.equal(await page.locator('.leaveWarning strong').innerText(),'1 篇筆記 · 1 張圖片 · 1 個資料夾 · 1 個其他附件')
    assert.ok(await page.locator('#panel').evaluate(n=>n.scrollWidth<=n.clientWidth))
    assert.equal(await page.locator(':focus').innerText(),'繼續編輯')
    if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/exit.png'})
    await button(page,'繼續編輯').click()
    assert.match(await page.evaluate(()=>work.notes[0].text),/Private lesson draft/)
    await exit('結束工作階段')
    await button(page,'捨棄並離開').click()
    assert.equal(await guarded(page),true)
    await page.keyboard.press('Escape')
    await exit('結束工作階段')
    await button(page,'捨棄並離開').click()
    await button(page,'確定捨棄').click()
    assert.equal(await guarded(page),false)
    assert.equal(await page.evaluate(()=>!work&&!db&&!urls.size&&!frame&&disconnected),true)
    assert.doesNotMatch(await page.title(),/^● /)
    assert.deepEqual(state.posts,initial)
    await page.context().close()
    console.log('PASS · 12 hours reading, 24 hours with drafts, native close canceled, memory only, item counts and confirmed discard')
  }
  for(const signOut of [false,true]){
    const {page,state,write,submit}=await fixture()
    await write()
    let release
    state.hold=new Promise(resolve=>{release=resolve})
    await submit(signOut)
    await page.getByText('Checking the branch on GitHub').waitFor()
    assert.equal(await guarded(page),true)
    assert.equal(state.signedOut,false)
    assert.equal(state.text,'Private lesson draft')
    assert.equal(await page.evaluate(()=>work.dirty.length),1)
    release()
    if(signOut)await page.getByText('Signed out').waitFor()
    else await page.waitForFunction(()=>!work&&disconnected)
    assert.equal(state.signedOut,signOut)
    const expected=signOut?['commit','tree','logout']:['commit','tree']
    assert.deepEqual(state.posts.slice(-expected.length),expected)
    assert.equal(await guarded(page),false)
    await page.context().close()
  }
  console.log('PASS · verified commit before ending session or signing out')
  {
    const {page,state,write,submit,exit}=await fixture()
    await write()
    state.reject=true
    await submit(true)
    await page.locator('#panelBody a[target="_blank"]').waitFor()
    assert.equal(await guarded(page),true)
    assert.equal(await page.evaluate(()=>work.notes[0].text),'Private lesson draft')
    await page.click('#dismiss')
    state.reject=false;state.stale=true
    await submit(true)
    await button(page,'Check last commit').waitFor()
    assert.equal(await page.evaluate(()=>work.dirty.length),1)
    assert.equal(state.signedOut,false)
    await page.click('#dismiss')
    await exit()
    assert.match(await page.locator('.leaveWarning').innerText(),/unconfirmed/)
    state.stale=false
    await button(page,'Check last commit').click()
    await page.waitForFunction(()=>!updating&&!pendingHead&&work&&!work.dirty.length)
    assert.equal(await guarded(page),false)
    assert.equal(state.signedOut,false)
    assert.equal(state.posts.filter(op=>op==='commit').length,2)
    await page.context().close()
    console.log('PASS · expired sign-in and unverified branch keep drafts, manual verification never signs out or resubmits')
  }
  {
    const {page,state,write,submit,exit}=await fixture()
    await write()
    await exit()
    await button(page,'Commit and leave').click()
    await button(page,'Keep editing').click()
    assert.equal(state.posts.includes('commit'),false)
    let release
    state.hold=new Promise(resolve=>{release=resolve})
    await submit(true)
    await page.getByText('Checking the branch on GitHub').waitFor()
    await button(page,'Stop waiting').click()
    await button(page,'Check last commit').waitFor()
    release()
    assert.equal(await guarded(page),true)
    assert.equal(await page.evaluate(()=>work.notes[0].text),'Private lesson draft')
    await button(page,'Check last commit').click()
    await page.waitForFunction(()=>!updating&&!pendingHead&&work&&!work.dirty.length)
    assert.equal(state.signedOut,false)
    assert.equal(state.posts.filter(op=>op==='commit').length,1)
    await page.context().close()
    console.log('PASS · canceled review and stopped verification never auto-exit or push twice')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
