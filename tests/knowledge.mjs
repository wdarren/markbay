import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const source=['reader/i18n.js','legacy/vendor/marked.js','legacy/vendor/js-yaml.js','reader/links.js','reader/model.js','reader/knowledge.js','reader/index-session.js']
  .map(path=>readFileSync(path,'utf8')).join('\n')
const {K,IndexSession,Drafts}=new Function(source+'\nreturn {K:Knowledge,IndexSession,Drafts:FolioModel.Drafts}')()
const id=s=>createHash('sha1').update('blob '+Buffer.byteLength(s)+'\0').update(s).digest('hex')
const a='草稿/Bay 旅行.md',b='首頁.md',shared='草稿/assets/共用.png',own='草稿/assets/燈塔.png'
const docs=new Map([
  [a,'---\r\ntags: [旅行, 海景]\r\nstatus: ongoing\r\naliases: [小島]\r\n---\r\n# 海島\r\n渡輪測試 #遊記/海岸\r\n![](assets/共用.png)\r\n![](assets/燈塔.png)\r\n[表格](assets/船班.xlsx)\r\n[來源](../首頁.md)\r\n[[無此文]]'],
  [b,'[旅行](草稿/Bay%20旅行.md#海島 "Title") [[Bay 旅行#海島|簡稱]] ![[共用.png]]\n`[[Bay 旅行]]`\n```md\n#fake [[假]]\n```\n'],
  ['資料/其他.md','小島 測試\n[[重名]]\n'],['甲/重名.md','This is A'],['乙/重名.md','This is B']
])
const mkFiles=()=>[...[...docs].map(([path,text])=>({path,sha:id(text),kind:'note'})),
  ...[shared,own,'草稿/assets/船班.xlsx','新/assets/燈塔.png'].map(path=>({path,kind:path.endsWith('xlsx')?'file':'image',sha:id(path)}))]
const create=(entries=mkFiles(),cache=[])=>{
  const reads=[],w=new Drafts(entries)
  const s=new IndexSession(w,cache,async f=>{
    reads.push(f.path)
    if(f.path.startsWith('.markbay/'))return {text:cache.find(c=>c.path===f.path).text}
    const text=docs.get(f.base.path)
    assert.equal(typeof text,'string')
    f.original=f.text=text
    return {text}
  },()=>{})
  return {s,w,reads}
}
const {s,w,reads}=create()
await s.start()
assert.equal(s.ready,true,s.warning)
assert.equal(reads.length,docs.size)
assert.equal(w.dirty.length,0)
const an=w.db.exact.get(a),bn=w.db.exact.get(b),row=s.rows.get(an),g=s.graph()
assert.deepEqual(row.tags,['旅行','海景','遊記/海岸'])
assert.deepEqual(row.aliases,['小島'])
assert.deepEqual(s.rows.get(bn).tags,[])
assert.deepEqual([...g.incoming.get(a)],[b])
assert.equal(g.broken.length,2)
assert.equal(g.broken.find(e=>e.raw==='重名').choices.length,2)
assert.equal(K.link(w.db,b,a,false),'[Bay 旅行](草稿/Bay%20旅行.md)')
assert.equal(K.link(w.db,b,a,true,'旅行'),'[[Bay 旅行|旅行]]')
assert.equal(K.link(w.db,b,'甲/重名.md',true),'[[甲/重名]]')
const query=K.query('tag:旅行 path:草稿 file:Bay content:測試 [status:ongoing]')
assert.deepEqual(K.match(an,row,query).needs,['測試'])
assert.equal(K.match(an,row,K.query('tag:其他')),null)
assert.equal(K.match(an,row,K.query('[status:done]')),null)
assert.equal(K.possible(await s.chunks(an),'渡輪'),true)
assert.equal(K.possible(await s.chunks(an),'火焰'),false)
assert.ok(K.possible(K.postings(' '.repeat(382)+'MAP'),'map'))
assert.equal(K.meta('```markdown\n[[不存在]]').links.length,0)
assert.equal(K.meta('````note\n```\n[[不存在]]\n````').links.length,0)
const masked='---\r\naliases: [小島]\r\n---\r\n😀小島 [小島](a.md) [[小島]] `小島`\r\n```md\r\n小島\r\n```\r\n<!--小島-->\r\nhttps://example.org/小島\r\nBay BayX'
assert.deepEqual(K.mentions(masked,['Bay','小島']).map(x=>masked.slice(x.at,x.at+x.label.length)),['小島','Bay'])
const cache=(await s.pack()).map(c=>({text:c.text,path:c.to,sha:id(c.text)}))
assert.equal(cache.length,2)
assert.ok(!cache.some(c=>c.text.includes('渡輪測試 #遊記')))
assert.equal(await K.blobId(an.text),an.sha)
assert.equal(await K.blobId(new Blob(['圖片'])),id('圖片'))
const warm=create()
warm.s.reuse(s)
await warm.s.start()
assert.deepEqual(warm.reads,[])
const again=create(mkFiles(),cache)
await again.s.start()
assert.deepEqual(again.reads,[K.paths.links])
await again.s.chunks(again.w.db.exact.get(a))
assert.deepEqual(again.reads,[K.paths.links,K.paths.search])
assert.deepEqual([...again.s.graph().incoming.get(a)],[b])
const bad=create(mkFiles(),cache.map(c=>({...c,text:'{'})))
await bad.s.start()
assert.equal(bad.s.ready,true)
assert.match(bad.s.warning,/重建/)
assert.throws(()=>K.unpack('{"version":1,"files":[{}]}','links'))
const dst='新/航線.md',plan=K.plan(w,g,a,dst)
assert.equal(plan.map.get(own),'新/assets/燈塔 (2).png')
assert.equal(plan.map.get('草稿/assets/船班.xlsx'),'新/assets/船班.xlsx')
assert.deepEqual([...plan.kept],[shared])
assert.ok(plan.affected.has(b))
assert.equal(w.dirty.length,0)
w.moveMany(plan.map)
assert.ok(an.text.includes('![](../草稿/assets/共用.png)'))
assert.ok(an.text.includes('![](assets/燈塔%20%282%29.png)'))
assert.ok(bn.text.includes('[[航線#海島|簡稱]]'))
assert.ok(bn.text.includes('[旅行](新/航線.md#海島 "Title")'))
assert.ok(bn.text.includes('`[[Bay 旅行]]`'))
assert.deepEqual([...s.graph().incoming.get(dst)],[b])
const changed=JSON.parse((await s.pack())[0].text)
assert.equal(changed.files.find(f=>f.path===dst).sha,id(an.text))
w.undoMove()
assert.equal(an.path,a)
assert.equal(an.text,docs.get(a))
assert.equal(bn.text,docs.get(b))
assert.equal(w.dirty.length,0)
w.reset()
assert.deepEqual([...s.graph().incoming.get(a)],[b])
assert.equal(w.dirty.length,0)
const p=K.plan(w,s.graph(),a,dst,true,false)
assert.equal(p.map.size,1)
w.moveMany(p.map,false);assert.equal(w.db.exact.get(b).text,docs.get(b))
w.reset()

// Model an existing draft and two notes that move together. The two incoming
// links must be resolved from the original tree, then rewritten in one pass.
{
  const {w:tree,s:index}=create()
  await index.start()
  const home=tree.db.exact.get(b),island=tree.db.exact.get(a)
  const draft=home.text+'\nunsaved\n'
  tree.update(home,draft)
  const graph=index.graph(),paths=[a,b]
  assert.throws(()=>K.planFiles(tree,graph,['甲/重名.md','乙/重名.md'],'新'),/衝突/)
  assert.throws(()=>K.planFiles(tree,graph,['甲/重名.md'],'乙'),/衝突/)
  assert.throws(()=>K.planFiles(tree,graph,[a],'草稿'),/已在/)
  assert.equal(K.planFiles(tree,graph,paths,'新',true,false).map.size,2)
  const batch=K.planFiles(tree,graph,paths,'新')
  assert.equal(batch.map.get(own),'新/assets/燈塔 (2).png')
  assert.ok(batch.kept.has(shared))
  assert.equal(tree.dirty.length,1)
  tree.moveMany(batch.map)
  assert.ok(home.text.includes('[旅行](Bay%20旅行.md#海島 "Title")'))
  assert.ok(island.text.includes('[來源](首頁.md)'))
  assert.ok(island.text.includes('../草稿/assets/共用.png'))
  assert.ok(tree.db.exact.has(shared))
  tree.undoMove()
  assert.equal(home.text,draft)
  assert.equal(island.text,island.original)
  assert.deepEqual(tree.dirty,[home])
  const extra=tree.create('new.md','note')
  tree.update(extra,'not committed')
  assert.throws(()=>tree.removeFiles([a,'missing.md']))
  assert.ok(tree.db.exact.has(a))
  tree.removeFiles([...paths,extra.path])
  assert.ok(tree.db.exact.has(shared))
  assert.deepEqual(tree.dirty.map(f=>f.path).sort(),paths.slice().sort())
  const other=tree.db.exact.get('資料/其他.md')
  tree.update(other,'edited after deletion')
  tree.undoDeletion()
  assert.equal(tree.db.exact.get('new.md').text,'not committed')
  assert.equal(other.text,'edited after deletion')
  assert.equal(home.text,draft)
  assert.equal(tree.dirty.length,3)
  tree.removeFiles([extra.path])
  tree.create(extra.path,'note')
  assert.throws(()=>tree.undoDeletion(),/占用/)
  tree.reset()
  assert.equal(tree.dirty.length,0)
  assert.ok(!tree.lastDeletion)
  console.log('PASS batch moves, collisions, shared assets, staged deletions and draft undo')
}

const rows=mkFiles()
rows.find(f=>f.path===a).path=dst
docs.set(dst,docs.get(a));docs.delete(a)
docs.set('乙/重名.md','完整新內容')
rows.find(f=>f.path==='乙/重名.md').sha=id('完整新內容')
const moved=create(rows,cache)
await moved.s.start()
assert.deepEqual(moved.reads,[K.paths.links,'乙/重名.md'])
const edge=moved.s.graph().broken.find(e=>e.source===b&&!e.wiki)
assert.equal(edge.suggest,dst)
assert.ok(K.retarget(docs.get(b),edge,dst,moved.w.db).includes('新/航線.md#海島'))
const c=create(rows)
c.s.start();c.s.close();await c.s.loading
assert.equal(c.s.ready,false)
console.log('PASS · incremental and lazy indexes, mixed links, aliases, filtering, safe attachment moves, duplicate names, repair, cancellation')

// A larger vault: one external edit, one removal, one addition, one rename.
const vault=Array.from({length:300},(_,i)=>{
  const path='筆記/'+i+'.md',text='# 專題 '+i+'\n\n驗證索引與測試 #旅行'
  docs.set(path,text)
  return {kind:'note',path,sha:id(text)}
})
const first=create(vault)
await first.s.start()
assert.equal(first.s.count,300)
const persisted=(await first.s.pack()).map(c=>({path:c.to,text:c.text,sha:id(c.text)}))
vault[2]={...vault[2],path:'移動/2.md'}
docs.set('移動/2.md',docs.get('筆記/2.md'))
vault.splice(3,1)
for(const [i,path] of [[0,'筆記/0.md'],[299,'筆記/新增.md']]){
  const text='已更新 '+i
  docs.set(path,text);vault[i]={kind:'note',path,sha:id(text)}
}
const second=create(vault,persisted)
await second.s.start()
assert.equal(second.s.count,2)
assert.equal(second.s.rows.size,300)
assert.deepEqual(second.reads,[K.paths.links,'筆記/0.md','筆記/新增.md'])
const saved=await second.s.pack()
assert.equal(second.reads.length,4)
assert.equal(second.reads.at(-1),K.paths.search)
for(const item of saved){
  const index=JSON.parse(item.text)
  assert.equal(index.files.length,300)
  assert.ok(!index.files.some(f=>f.path==='筆記/3.md'||f.path==='筆記/2.md'))
  assert.ok(index.files.some(f=>f.path==='移動/2.md'))
}
console.log('PASS · 300 notes, 2 new or changed bodies read, deletion and unchanged move resolved by path and SHA')

{
  const md='![photo](New%20copy.png) ![[New copy.png|160]]\n`![](New%20copy.png)`\n![[same.png]]'
  const tree=new Drafts([
    {path:'editor.md',kind:'note',text:md,original:md,sha:id(md)},
    ...['first image.png','x/same.png','y/same.png','unused.pdf'].map(path=>({
      path,kind:path.endsWith('.pdf')?'file':'image',sha:id(path.includes('same')?'other':path.endsWith('pdf')?'doc':'photo')
    }))
  ])
  const copy=tree.create('New copy.png','image',new Blob(['photo']))
  const graph=K.graph(tree,new Map(tree.notes.map(f=>[f,K.meta(f.text)])))
  const items=await K.assetIndex(tree,graph)
  const keep=items.find(i=>i.f.path==='first image.png')
  assert.equal(keep.group.length,2)
  assert.equal(keep.group[1].f,copy)
  assert.deepEqual(items.filter(i=>!i.ambiguous&&!i.sources.length&&i.group.length===1).map(i=>i.f.path),['unused.pdf'])
  assert.equal(items.filter(i=>i.ambiguous).length,2)
  assert.throws(()=>K.mergePlan(tree,items.find(i=>i.ambiguous)))
  const plan=K.mergePlan(tree,keep)
  assert.deepEqual(plan.paths,['New copy.png'])
  assert.equal(plan.edits.length,1)
  const f=tree.notes[0]
  f.text+=' changed'
  assert.throws(()=>tree.removeFiles(plan.paths,plan.edits))
  assert.equal(tree.db.exact.get(copy.path),copy)
  f.text=md
  tree.removeFiles(plan.paths,plan.edits)
  assert.equal(f.text,'![photo](first%20image.png) ![[first image.png|160]]\n`![](New%20copy.png)`\n![[same.png]]')
  f.text+=' later'
  assert.throws(()=>tree.undoDeletion())
  f.text=plan.edits[0].next
  tree.undoDeletion()
  assert.equal(f.text,md)
  assert.equal(tree.db.exact.get(copy.path),copy)
  assert.equal(copy.unused,false)
  console.log('PASS · attachment identity, ambiguous links, encoded paths, wiki aliases, merge and protected undo')
}

{
  const note=(path,text)=>({path,kind:'note',sha:id(text),text,original:text})
  const image=path=>({path,kind:'image',sha:id(path)})
  const photos=['assets/solo.png','assets/shared.png','assets/changed.png','assets/never.png','other.png','x/assets/same.png','y/assets/same.png'].map(image)
  const entries=[...photos,note('Kept.md','![[same.png]]\n![now](assets/shared.png)'),note('Renamed.md','moved text'),note('to-delete.md','![[x/assets/same.png]] ![](assets/shared.png) ![](assets/solo.png)')]
  const tree=new Drafts(entries)
  const graph=()=>K.graph(tree,new Map(tree.notes.map(f=>[f,K.meta(f.text)])))
  assert.deepEqual(K.exclusiveImages(tree,graph(),['to-delete.md']).map(f=>f.path),['assets/solo.png'])
  tree.removeFiles(['to-delete.md'])
  const items=await K.assetIndex(tree,graph())
  const old=photos.map(f=>f.path.endsWith('changed.png')?{...f,sha:id('different')}:f)
  K.traceImages(tree,items,[{files:old,notes:[
    note('Deleted.md','![[solo.png]] ![[shared.png]] ![[changed.png]] ![[other.png]] ![[x/assets/same.png]]'),
    {...note('Old name.md','![[never.png]]'),sha:id('moved text')},
    note('other/Kept.md','![[never.png]]')
  ]}])
  assert.deepEqual(items.filter(i=>i.origins?.size).map(i=>i.f.path),['assets/solo.png'])
  console.log('PASS shared, unreferenced, replaced, renamed, moved, outside assets and ambiguous images excluded')
}
