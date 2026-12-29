// Run the built shell and editor with a fixture vault. No requests leave Chromium.
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright-core')
const code=readFileSync('dist/markbay.js','utf8')
const {staticPage}=await import('data:text/javascript;base64,'+Buffer.from(code+'\nexport {staticPage}').toString('base64'))
const docs={'Trip/A.md':'# A\n\n[See C](C.md)\n','Trip/B.md':'[See A](A.md)\n','Trip/C.md':'[[A]]\n','Other/A.md':'# Other','Archive/Index.md':'# Index'}
const files=Object.keys(docs).map((path,i)=>({path,kind:'note',sha:String(i+1).repeat(40),size:docs[path].length}))
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
try{
  for(const touch of [false,true]){
    const page=await browser.newPage({locale:touch?'en':'zh-TW',hasTouch:touch,viewport:touch?{width:744,height:1133}:{width:1280,height:850}})
    const errors=[],writes=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(4000)
    await page.route('**/*',async r=>{
      const req=r.request(),path=new URL(req.url()).pathname
      if(req.method()==='POST'){
        const d=req.postDataJSON()
        if(!/\/(tree|file)$/.test(path))writes.push(path)
        const data=path.endsWith('/tree')?{repo:'demo/notes',branch:'main',mode:'write',repoId:'5',sha:'a'.repeat(40),ticket:{},files}:{text:docs[d.path]}
        return r.fulfill({json:{ok:true,...data}})
      }
      const res=staticPage(path)
      return r.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())})
    })
    const hit=async locator=>touch?locator.tap():locator.click()
    const press=selector=>hit(page.locator(selector))
    const panel=(zh,en)=>hit(page.locator('#panel').getByRole('button',{name:touch?en:zh,exact:true}))
    const sidebar=async()=>{if(!await page.locator('#sidebar').isVisible())await press('#side')}
    const toggle=name=>hit(page.getByRole('checkbox',{name:'Trip/'+name+'.md',exact:true}))
    const dirty=()=>page.evaluate(()=>work.dirty.map(packChange).map(({from,to})=>[from,to]))
    await page.goto('https://test.example/')
    await page.waitForFunction(()=>indexSession?.ready)
    await page.evaluate(()=>go('Trip/A.md'))
    await press('#edit')
    const frame=page.frameLocator('#editorSlot iframe')
    await hit(frame.locator('#paper [data-local="C.md"]'))
    await page.waitForFunction(()=>active==='Trip/C.md'&&editing)
    await page.evaluate(()=>{const f=db.exact.get('Trip/A.md');work.update(f,f.text+'draft');sync()})
    await sidebar()
    if(!touch)await page.evaluate(()=>width(190))
    const fits=id=>page.evaluate(id=>{
      const row=document.getElementById(id)
      return row.scrollWidth<=row.clientWidth
    },id)
    assert.ok(await fits('addRow'))
    await press('#selectFiles')
    await toggle('A');await toggle('C');await toggle('C')
    assert.match(await page.innerText('#batchCount'),/1/)
    await page.fill('#query','file:C.md')
    await toggle('C')
    await page.fill('#query','')
    assert.equal(await page.locator('#tree [aria-checked=true]').count(),2)
    assert.match(await page.innerText('#batchCount'),/2/)
    assert.ok(await fits('batchRow'))
    await press('#batchMove')
    await page.selectOption('#panel select','Other')
    await panel('預覽移動','Preview move')
    assert.match(await page.innerText('#panel .failure'),/Other\/A.md/)
    assert.equal((await dirty()).length,1)
    await page.selectOption('#panel select','Archive')
    await panel('預覽移動','Preview move')
    assert.match(await page.innerText('#panel'),/Trip\/A.md → Archive\/A.md/)
    assert.equal((await dirty()).length,1)
    await panel('套用至草稿','Apply to draft')
    await page.waitForFunction(()=>active==='Archive/C.md')
    assert.deepEqual(await dirty(),[['Trip/A.md','Archive/A.md'],['Trip/B.md','Trip/B.md'],['Trip/C.md','Archive/C.md']])
    assert.equal(await page.evaluate(()=>db.exact.get('Trip/B.md').text),'[See A](../Archive/A.md)\n')
    await sidebar();await press('#changes')
    await panel('復原上次搬移與連結更新','Undo last move and link updates')
    await page.waitForFunction(()=>active==='Trip/C.md')
    await sidebar();await press('#selectFiles')
    await toggle('A');await toggle('C')
    await press('#batchDelete')
    assert.deepEqual(await page.locator('#panel .confirmRow').allTextContents(),['Trip/A.md','Trip/C.md'])
    await panel('取消','Cancel')
    assert.equal((await dirty()).length,1)
    await press('#batchDelete');await panel('列入刪除','Mark for deletion')
    assert.deepEqual(await dirty(),[['Trip/A.md',null],['Trip/C.md',null]])
    assert.equal(await page.evaluate(()=>db.exact.has('Trip/B.md')),true)
    await sidebar();await press('#changes')
    await panel('復原上次批次刪除','Undo last batch deletion')
    assert.equal(await page.evaluate(()=>db.exact.get('Trip/A.md').text),docs['Trip/A.md']+'draft')
    assert.deepEqual(await dirty(),[['Trip/A.md','Trip/A.md']])
    assert.deepEqual(errors,[])
    assert.deepEqual(writes,[])
    await page.close()
    console.log('PASS editor note link, multi-select, search, collision, preview, move/delete and undo',touch?'touch EN':'desktop ZH')
  }
}finally{await browser.close()}
