// Browser-level editor regressions. Nothing leaves the intercepted test origin.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
const {chromium}=createRequire(import.meta.url)('playwright-core')
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
const page=await browser.newPage({locale:'zh-TW',viewport:{width:1250,height:780}})
const assets=JSON.parse(readFileSync('dist/markbay.js','utf8').split('const ASSETS = ')[1].split(';\n\n// worker/auth.js')[0])
page.setDefaultTimeout(6000)
const note='Trips/Log.md',initial='First\n\nSecond\nThird\n\nLast'
const files=[{path:note,kind:'note',sha:'b'.repeat(40),size:initial.length}]
const errors=[],requests=[],commits=[]
let interrupt=false
page.on('pageerror',e=>{errors.push(e);console.error(e.stack)})
await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url())
  if(url.hostname!=='test.example'){errors.push(url.hostname);return route.abort()}
  const path=url.pathname==='/'?'/index.html':url.pathname
  if(req.method()==='POST'){
    const q=req.postDataJSON()
    if(path.endsWith('/attachments')){
      requests.push(q.items.map(i=>i.to))
      if(interrupt&&requests.length===2)return route.fulfill({status:502,json:{ok:false,code:'tool_error'}})
      const receipts=q.items.map(i=>({size:Buffer.from(i.content,'base64').length,sha:'c'.repeat(40),proof:'x'.repeat(43)}))
      return route.fulfill({json:{ok:true,receipts}})
    }
    if(path.endsWith('/commit')){
      commits.push(q.changes)
      return route.fulfill({status:409,json:{ok:false,code:'revision_changed'}})
    }
    const data=path.endsWith('/tree')?{repo:'demo/notes',branch:'main',mode:'write',repoId:'3',sha:'a'.repeat(40),ticket:{},files}:{text:initial}
    return route.fulfill({json:{ok:true,...data}})
  }
  return route.fulfill({body:assets[path],contentType:path.endsWith('.html')?'text/html;charset=utf-8':path.endsWith('.js')?'text/javascript;charset=utf-8':'text/css'})
})
try{
  await page.goto('https://test.example/')
  await page.waitForFunction(()=>document.querySelector('#noteCount').textContent==='1')
  await page.evaluate(n=>go(n),note);await page.click('#edit')
  const f=page.frameLocator('#editorSlot iframe'),paper=f.locator('#paper'),code=f.locator('#code'),src=f.locator('#src')
  const read=()=>paper.evaluate(()=>cur().md)
  const usage=()=>page.evaluate(()=>work.usage())
  const set=async md=>{await paper.evaluate((p,value)=>applySource(value),md)}
  const cursor=(text,offset)=>paper.evaluate((p,[word,off])=>{
    p.focus()
    const walk=document.createTreeWalker(p,NodeFilter.SHOW_TEXT)
    for(let n=walk.nextNode();n;n=walk.nextNode())if(n.data===word){getSelection().collapse(n,off);return}
    throw Error('Missing text '+word)
  },[text,offset])
  const key=k=>page.keyboard.press(k)
  await paper.waitFor()
  for(const [word,off,k] of [['Second',0,'Backspace'],['First',5,'Delete']]){
    await cursor(word,off);await key(k)
    assert.equal(await read(),'First\nSecond\nThird\n\nLast')
    await key('Control+z');assert.equal(await read(),initial)
    await key('Control+y');assert.equal(await read(),'First\nSecond\nThird\n\nLast')
    await key('Control+z')
  }
  const long='---\ntags: [example]\n---\n# Title\n\n'+'Repeated\n\n'.repeat(48)+'## Trip\n\nA **景色** and [photo](first.md)\nNext line\n\n'+'Repeated\n\n'.repeat(30)
  await set(long)
  await cursor('景色',1)
  await paper.evaluate(p=>p.querySelector('strong').scrollIntoView({block:'center'}))
  const y=()=>paper.evaluate(p=>p.querySelector('strong').getBoundingClientRect().y)
  const start=await y()
  await code.click()
  assert.equal(await src.evaluate(s=>s.selectionStart),long.indexOf('景色')+1)
  await code.click()
  assert.ok(Math.abs(await y()-start)<6)
  assert.deepEqual(await paper.evaluate(()=>[getSelection().focusNode.data,getSelection().focusOffset]),['景色',1])
  await code.click()
  await src.evaluate((s,i)=>s.setSelectionRange(i,i+4,'backward'),long.indexOf('Next line'))
  await code.click()
  assert.equal(await paper.evaluate(()=>getSelection().toString()),'Next')
  await code.click()
  assert.deepEqual(await src.evaluate(s=>[s.selectionStart,s.selectionDirection]),[long.indexOf('Next line'),'backward'])
  await code.click()
  assert.equal(await read(),long)
  console.log('PASS · one blank line at a time, undo/redo, YAML, repeated paragraphs, formatting, scroll and backward selections')
  await set('Top\n\nMiddle\n\nBottom')
  await cursor('Bottom',6)
  await paper.evaluate(async()=>{
    const c=document.createElement('canvas')
    c.width=2100;c.height=200
    const ctx=c.getContext('2d')
    for(let x=0;x<c.width;x++){
      ctx.fillStyle='rgb('+x%255+',130,95)';ctx.fillRect(x,0,1,200)
    }
    const blob=await new Promise(done=>c.toBlob(done,'image/png'))
    window.testImage=blob
    await insert([blob])
  })
  const image=paper.locator('img').first()
  await image.waitFor()
  assert.equal(await paper.locator('figcaption').count(),0)
  const original=await read()
  assert.match(original,/!\[\]\(assets\/Log\d{8}-\d{6}\.webp\)/)
  assert.equal(await image.evaluate(el=>el.naturalWidth),1920)
  const drag=async ctrl=>{
    const a=await image.boundingBox(),b=await paper.locator('p').filter({hasText:'Middle'}).boundingBox()
    if(ctrl)await page.keyboard.down('Control')
    await page.mouse.move(a.x+a.width*.35,a.y+a.height*.5)
    await page.mouse.down()
    await page.mouse.move(b.x+50,b.y+(ctrl?b.height-3:3),{steps:10})
    await f.locator('#dropGuide').waitFor({state:'visible'})
    await page.mouse.up()
    if(ctrl)await page.keyboard.up('Control')
    await f.locator('#dropGuide').waitFor({state:'hidden'})
  }
  await drag(false)
  const moved=await read()
  assert.equal((moved.match(/!\[\]/g)||[]).length,1)
  assert.ok(moved.indexOf('![]')<moved.indexOf('Middle'),moved)
  await key('Control+z');assert.equal(await read(),original)
  await key('Control+y');assert.equal(await read(),moved)
  await drag(true)
  assert.equal((await read()).match(/!\[\]/g).length,2)
  assert.equal((await usage()).images,1)
  await image.click();await key('Delete')
  assert.equal((await usage()).images,1)
  await image.click();await f.locator('#pictools button').last().click()
  assert.equal((await usage()).bytes,0)
  assert.equal((await usage()).excluded,1)
  assert.ok((await usage()).saved>0)
  assert.equal(await page.locator('#tree .treeItem[title$=".webp"]').count(),0)
  await key('Control+z');assert.equal((await usage()).images,1)
  await key('Control+z');assert.equal((await read()).match(/!\[\]/g).length,2)
  await key('Control+z');assert.equal(await read(),moved)
  await code.click()
  await src.fill('Removed');assert.equal((await usage()).images,0)
  await src.fill(moved);assert.equal((await usage()).images,1)
  await src.fill('Only new pictures')
  await page.click('#quality')
  await src.press('Control+End')
  await src.evaluate(async()=>insert(Array(9).fill(window.testImage)))
  assert.equal((await usage()).images,9)
  assert.equal((await src.inputValue()).match(/\.png\)/g).length,9)
  assert.equal(await page.locator('#quality').getAttribute('aria-pressed'),'true')
  assert.match(await page.locator('#capacity').textContent(),/9 圖/)
  console.log('PASS · WebP size cap, preserve original, drag guide, move, Ctrl-copy, remove, undo, restore and reclaim in both modes')
  async function review(){
    await page.click('#changes')
    assert.match(await page.locator('.usage').innerText(),/已排除未引用的新圖片 1/)
    await page.fill('#commitMessage','Fixture')
    await page.getByRole('button',{name:'提交並推送',exact:true}).click()
  }
  const confirm=async()=>{
    await page.getByRole('button',{name:'確認提交並推送'}).click()
    await page.locator('#panelBody .error').waitFor()
    await page.click('#dismiss')
  }
  await review()
  assert.equal(requests.length,0);assert.equal(commits.length,0)
  interrupt=true
  await confirm()
  assert.deepEqual(requests.map(a=>a.length),[8,1]);assert.equal(commits.length,0)
  assert.equal((await usage()).images,9)
  interrupt=false
  await review();await confirm()
  assert.deepEqual(requests.map(a=>a.length),[8,1,8,1]);assert.equal(commits.length,1)
  assert.equal(commits[0].filter(c=>c.receipt).length,9)
  assert.equal(commits[0].some(c=>c.image||c.pdf||c.to.endsWith('.webp')),false)
  const index=JSON.parse(commits[0].find(c=>c.to==='.markbay/index.json').text)
  assert.equal(index.files.filter(f=>f.kind==='image').length,9)
  assert.equal(index.files.some(f=>f.path.endsWith('.webp')),false)
  assert.deepEqual(errors,[])
  console.log('PASS · no upload before final review, split requests, interrupted upload retains drafts, no excluded images in index or commit')
}finally{await browser.close()}
