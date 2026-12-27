// Exercise the picker against suspended and failing requests without a network.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import vm from 'node:vm'
const source=await readFile('reader/switch.js','utf8')
const controls=new Map()
const $=id=>{
  if(!controls.has(id))controls.set(id,{
    addEventListener(){},replaceChildren(){},focus(){},close(){this.open=false},showModal(){this.open=true},
    classList:{remove(){},toggle(){}},lastChild:{}
  })
  return controls.get(id)
}
let resolve,reject
const dirty={path:'資料夾/草稿.md',text:'測試中'}
const env={
  mbText:Object.assign(key=>key,{locale:()=>'zh-TW'}),
  $,AbortController,working:false,pendingHead:'',sample:false,disconnected:false,
  document:{},current:{repo:'test/one',branch:'main',mode:'read'},
  controller:new AbortController(),ticket:{},work:{dirty:[dirty]},
  mobile:{matches:false},db:{exact:new Map(),dirs:new Map()},openDirs:new Set(),
  status(){},startIndex(){},sync(){},refresh(){},changesPanel(){},renderSelection(){},disposePage(){},
  el(){},repoName(){return 'one'},target(){return 'test/one'},writable(){return false},
  hasDrafts(){return env.work.dirty.length>0},snapshot(){return env.work.dirty.map(f=>[f,f.text])},
  api:()=>new Promise((yes,no)=>{resolve=yes;reject=no}),
  showError(node,e){node.textContent=e.message},clearTimeout(){},noticeTimer:0,
  resetWorking(){env.work={dirty:[]}},receiveTree(){return true},go(){},
  active:'資料夾/草稿.md',head:'',stack:[],sha:'',lastSync:'',identity:null,updating:false,files:[dirty]
}
const ctx=vm.createContext(env)
vm.runInContext(source,ctx)
env.renderSelection()
assert.equal(controls.has('profile'),false)
assert.equal($('repo').onclick,env.openPicker)
assert.equal($('footLink').onclick,env.openPicker)
assert.match($('repo').title,/唯讀/)
const simulate=()=>vm.runInContext("pickerRun=new AbortController();picker.open=true;repoInput.value='test/other';branchInput.value='topic/notes';repoChoices.set('test/other',{canWrite:true});branchChoices.set('topic/notes',{});pickControls()",ctx)
const start=()=>$('pickOpen').onclick()
const tree={repo:'test/other',branch:'topic/notes',mode:'read',sha:'f'.repeat(40),ticket:{},files:[]}
const kept=()=>{assert.equal(env.current.repo,'test/one');assert.equal(env.work.dirty[0],dirty);assert.equal(env.controller.signal.aborted,false)}
simulate()
await start()
assert.equal($('pickWarning').hidden,false)
assert.equal($('pickOpen').textContent,'捨棄並切換')
kept()
let inFlight=start()
kept()
reject(new Error('offline'));await inFlight
assert.equal($('pickState').textContent,'offline')
kept()
await start()
inFlight=start()
$('pickCancel').onclick()
resolve(tree);await inFlight
kept()
simulate();await start()
inFlight=start();dirty.text='another change';resolve(tree);await inFlight
kept()
assert.match($('pickState').textContent,/重新確認/)
await start();inFlight=start();resolve(tree);await inFlight
assert.equal(env.work.dirty.length,0)
assert.equal(env.current.repo,'test/other')
assert.equal(env.current.branch,'topic/notes')
console.log('PASS · failed loads, cancelled requests and late edits preserve drafts, discard only on successful switch')

assert.equal(controls.has('pickRead'),false)
assert.equal(controls.has('pickWrite'),false)
assert.deepEqual(Object.keys(env.choice()).sort(),['branch','repo'])
assert.equal(env.current.mode,'read')
