// Minimal DOM simulation. GitHub responses and the clipboard file are fixtures.
const {JSDOM}=require("jsdom"),vm=require("vm"),assert=require("node:assert/strict"),fs=require("node:fs")
const assets=JSON.parse(fs.readFileSync("dist/markbay.js","utf8").split("const ASSETS = ")[1].split(';\n\n// worker/auth.js')[0])
const note='筆記.md', md='# 標題\n\ntest\n## 目標\n\n測試\n'
const origin='https://notes.example'
let mode='read'
function load(page,parent){
  const dom=new JSDOM(assets[page],{url:origin+page,runScripts:'outside-only',pretendToBeVisual:true})
  const w=dom.window,d=w.document
  Object.defineProperty(w.navigator,'language',{value:'zh-TW'})
  if(parent)w.parent=parent
  Object.assign(w,{TextEncoder,TextDecoder,structuredClone,fetch:async (url,opts)=>{
    const op=url.split('/').at(-1)
    const data={tree:{repo:"demo/notes",branch:"main",repoId:'5',mode,sha:"a".repeat(40),ticket:{},files:[{path:note,sha:"b".repeat(40),kind:'note',size:5}]},file:{text:md}}[op]
    assert.ok(data,op);return Response.json({ok:true,...data})
  },matchMedia:()=>({matches:false,addEventListener(){}}),IntersectionObserver:class{observe(){}disconnect(){}},ResizeObserver:class{observe(){}disconnect(){}}})
  w.URL.createObjectURL=()=>'blob:fake';w.URL.revokeObjectURL=()=>{}
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true}
  w.HTMLDialogElement.prototype.close=function(){this.open=false}
  w.HTMLElement.prototype.scrollIntoView=()=>{}
  w.HTMLElement.prototype.scrollTo=()=>{}
  d.execCommand=()=>false
  for(const tag of d.scripts){
    const p=new URL(tag.src).pathname
    assert.ok(assets[p],p);new vm.Script(assets[p],{filename:p}).runInContext(dom.getInternalVMContext())
  }
  return w
}
const tick=()=>new Promise(r=>setImmediate(r))
async function main(){
 const w=load('/index.html'), $=id=>w.document.getElementById(id)
 await tick()
 assert.equal($('noteCount').textContent,'1',$('page').textContent)
 await w.go(note)
 assert.equal($('edit').hidden,true)
 assert.equal($('addNote').disabled,true)
 assert.equal($('selectFiles').disabled,true)
 assert.ok($('page').textContent.includes('目標'),$('page').textContent)
 mode='write';await w.refresh()
 assert.equal($('edit').hidden,false)
 assert.equal($('addNote').disabled,false)
 assert.equal($('selectFiles').disabled,false)
 $('edit').click()
 const e=load('/edit/index.html',w),t=id=>e.document.getElementById(id)
 assert.equal(t('paper').querySelector('h1').textContent,'標題')
 // Simulate the native paragraph split followed by typing. Assert the saved
 // Markdown and the actual review panel, including the otherwise invisible '+'.
 const paper=t('paper'),first=paper.querySelector('p'),src=t('src')
 function checkSource(expected){
   t('code').click()
   assert.equal(src.value,expected)
   t('code').click()
 }
 function input(type,block){
   e.getSelection().collapse(block,0)
   paper.dispatchEvent(new e.InputEvent('input',{inputType:type,bubbles:true}))
 }
 function enter(block,tag='p'){
   const next=e.document.createElement(tag)
   next.innerHTML='<br>';block.after(next)
   input('insertParagraph',next)
   return next
 }
 const line=enter(first)
 checkSource(md.replace('test','test\n'))
 line.textContent='test Markbay 1.1';input('insertText',line)
 const once=md.replace('test','test\ntest Markbay 1.1')
 checkSource(once)
 $('changes').click()
 assert.equal($('panelBody').querySelector('.lineCounts').textContent,'+ 新增 1 行')
 assert.equal($('panelBody').querySelector('.plus .lineText').textContent,line.textContent)
 $('panel').close()
 const blank=enter(line,'div'),last=enter(blank,'div')
 last.textContent='再來一行';input('insertText',last)
 checkSource(once.replace('## 目標','\n再來一行\n## 目標'))
 last.remove();blank.remove();line.remove();input('historyUndo',first)
 assert.equal($('dirtyN').textContent,'0')
 t('code').click()
 assert.equal(src.value,md)
 src.value=md.replace('## 目標','typed in source\n\n## 目標')
 src.dispatchEvent(new e.Event('input',{bubbles:true}))
 assert.equal($('dirtyN').textContent,'1')
 src.setSelectionRange(src.value.length,src.value.length)
 await e.insert([new e.File(['png'],'test.png',{type:'image/png'})])
 assert.equal($('dirtyN').textContent,'2')
 assert.match(src.value,/assets\/筆記\d{8}-\d{6}\.png/)
 $('changes').click()
 assert.ok($('commitMessage'))
 assert.match($('panelBody').textContent,/assets\/筆記\d{8}-\d{6}\.png/)
 assert.equal(w.dispatchEvent(new w.Event('beforeunload',{cancelable:true})),false)
 console.log("PASS · simulated DOM read/write, heading, Markdown, picture, pending changes, warning")
 e.close();w.close()
}
main().catch(e=>{console.error(e);process.exit(1)})
