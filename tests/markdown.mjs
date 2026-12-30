// Exercise the real editor input path with a tiny DOM fixture. No vault content.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const text=data=>({nodeType:3,data})
const block=(tagName,value)=>({nodeType:1,tagName,dataset:{},style:{},childNodes:[text(value)]})
const P={childNodes:[]},note={md:''}
const ctx=vm.createContext({P,cur:()=>note,$:()=>({addEventListener(){}}),source:false,layoutSections(){},stats(){},save(){},toast(){}})
for(const file of ['reader/i18n.js','legacy/vendor/marked.js','editor/layout.js','editor/markdown.js'])vm.runInContext(readFileSync(file,'utf8'),ctx)
const {capture,write}=vm.runInContext('MarkdownLayout',ctx)
const layout=(src,rows)=>capture(src,rows,ctx.marked.lexer(src))
const load=(md,children)=>{
  note.md=md;P.childNodes=children
  assert.equal(ctx.rememberBlocks(),true)
}
const head='---\ntags: [test]\n---\n'
for(const suffix of ['','\n','\n\n\n']){
  const a=block('H1','Title'),b=block('H2','Next'),c=block('H3','Details')
  const section='## Next\n\nIntro\n\nStudy\n\n\nNotes\n### Details'+suffix
  const prefix=head+'Source\n# Title\n\n'
  const md=prefix+section
  load(md,[block('P','Source'),a,b,block('P','Intro'),block('P','Study'),block('P','Notes'),c])
  const insert=block('DIV','')
  P.childNodes.splice(2,0,insert)
  // Enter creates an empty visual block. It must never take ownership of H2.
  for(const value of ['','t','te','tes','test','測','測試']){
    insert.childNodes=value?[text(value)]:[block('BR','')]
    ctx.saveRich()
    assert.equal(note.md,prefix+value+'\n'+section)
  }
  P.childNodes.splice(2,1)
  ctx.saveRich();assert.equal(note.md,md)
  P.childNodes[3].childNodes=[text('New intro')]
  ctx.saveRich();assert.equal(note.md,md.replace('Intro','New intro'))
}
const row=(tag,text,extra={})=>({node:{},tag,text,...extra})
const title=row('H1','# A'),next=row('H2','## B'),last=row('P','last')
const example='# A\n## B\nlast'
const original=layout(example,[title,next,last])
assert.equal(write(original,[title,row('P','test'),next,last]),'# A\ntest\n## B\nlast')
assert.equal(write(original,[title,next,last]),example)
assert.equal(write(original,[title,last]),'# A\nlast')
const a=row('P','*same*'),b=row('P','*same*')
const repeated='_same_  \n\n*same*\n\n\n# A'
const repeats=layout(repeated,[a,b,title])
assert.equal(write(repeats,[a,row('P','added'),b,title]),'_same_  \n\nadded\n\n*same*\n\n\n# A')
assert.equal(write(repeats,[a,{...b,text:'typed'},title]),'_same_  \n\ntyped\n\n\n# A')
const fig=row('FIGURE','![x](img.png)'),italic=row('P','*cap*')
const table=row('TABLE','| x |\n| --- |\n| y |')
const pad=row('P','',{placeholder:true})
const src='\n\n# A\n\n![x](img.png)\n\n\n_cap_\n\n|x|\n|---|\n|y|\n\n'
const refs=layout(src,[title,fig,italic,table,pad])
assert.equal(write(refs,[{...title,text:'# Z'},fig,italic,table,pad]),src.replace('# A','# Z'))
const empty=layout('',[pad])
assert.equal(write(empty,[{...pad,text:'new'}]),'new')
const line=(text,extra={})=>row('P',text,{continuation:true,...extra})
assert.equal(write(empty,[pad,line('',{placeholder:true})]),'\n')
assert.equal(write(empty,[pad]),'')
// Preserve original spacing, reference definitions, and raw inline syntax.
for(const end of ['','\n','\n\n','\n## B','\n\n\n## B','\n\n[ref]: /url\n\n## B']){
  const tail=end.includes('##')?[next]:[]
  const layoutA=layout('_same_'+end,[a,...tail])
  assert.equal(write(layoutA,[a,line('added'),...tail]),'_same_\nadded'+end)
  assert.equal(write(layoutA,[a,line(''),line('added'),...tail]),'_same_\n\nadded'+end)
  assert.equal(write(layoutA,[a,...tail]),'_same_'+end)
}
const mid=row('P','abcd')
const split=layout('abcd\n\nlast',[mid,last])
assert.equal(write(split,[{...mid,text:'ab'},line('cd'),last]),'ab\ncd\n\nlast')
assert.equal(write(split,[row('P','ab'),line('cd',{node:mid.node}),last]),'ab\ncd\n\nlast')
const linkDef='intro\n\n[abc]: https://example.com\n\n# A'
const intro=row('P','intro')
assert.equal(write(layout(linkDef,[intro,title]),[{...intro,text:'start'},title]),linkDef.replace('intro','start'))
const list=row('UL','- one\n- two'),fence=row('PRE','```js\nx\n```')
const code='# A\n\n* one\n* two\n\n~~~js\nx\n~~~\n\n## B\n\nlast'
const codeLayout=layout(code,[title,list,fence,next,last])
assert.equal(write(codeLayout,[title,row('P','test'),list,fence,next,last]),'# A\ntest\n\n'+code.slice(5))
assert.throws(()=>layout('# A\n\n## B',[title]),/Missing/)
assert.throws(()=>layout('# A\n\n## B',[title,last]),/Heading/)
console.log('PASS · Enter and typing preserve headings, intro, spacing, YAML, EOF, duplicate text, figures, tables, lists, definitions and fences')

ctx.esc=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;')
vm.runInContext(readFileSync('reader/format.js','utf8'),ctx)
const tidy=vm.runInContext('MarkdownFormat.format',ctx)
const yaml='\uFEFF---\ntitle: "A"\ntext: |\n  1\n\n\n  2\n---\n'
const raw='#   Title\nHello  \nWorld\n\n\n\n## Second\n-   [x] Task\n    -   Sub\n-   Last\n'
const expected='# Title\n\nHello  \nWorld\n\n## Second\n\n- [x] Task\n  - Sub\n- Last\n'
assert.equal(tidy(raw),expected)
for(const eol of ['\n','\r\n']){
  const lines=s=>s.replaceAll('\n',eol)
  for(const block of [
    '```js\n#    title\n\n\nconst n = 2\n```',
    '    code\n\n\n    still code',
    '> note  \n> next\n>\n> -  list',
    '| x | y |\n| --- | --- |\n| [[note]] | ![](assets/foo.png) |',
    '[00:15](https://youtu.be/AbCdEfGhI_1?t=15) ![[image.jpg|400]] [PDF](assets/a%20b.pdf#page=1)',
    '1. [x] complete\n   2. sub\n2. next',
    '<pre>\na\n\n\nb\n</pre>'
  ]){
    const result=tidy(lines(yaml+raw+'\n\n'+block+'\n'))
    assert.ok(result.startsWith(lines(yaml)),block)
    assert.ok(result.includes(lines(block)),block)
    assert.equal(tidy(result),result)
  }
}
assert.equal(tidy('---\nkey: value\n\n\nraw'),'---\nkey: value\n\n\nraw')
console.log('PASS Markdown formatting, nesting, task states, BOM, YAML, code, breaks, tables, links and idempotence')
