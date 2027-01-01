import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import vm from 'node:vm'
const ctx=vm.createContext({})
for(const file of ['legacy/vendor/marked.js','reader/notation.js'])vm.runInContext(readFileSync(file,'utf8'),ctx)
const {marked,Notation}=vm.runInContext('({marked,Notation})',ctx)
const kinds=src=>[...marked.parse(src).matchAll(/data-mb="(\w+)"/g)].map(m=>m[1])
assert.deepEqual(kinds('單價 $20，合計 $40。 $20 and $30. $1,234.90 / $100.'),[])
assert.deepEqual(kinds('共 $1,250.50元，接著算$x_i^2$。票價 $20，範例 `$y$`。'),['math'])
assert.equal(marked.parse('費用 $20台幣，算$x$。').trim(),
  '<p>費用 $20台幣，算<span data-mb="math">$x$</span>。</p>')
assert.deepEqual(kinds('A lone $sign before `$code$` and $x$. $20 / $50.'),['math'])
assert.deepEqual(kinds('a \\$5 and \\$x\\$ plus $2 + 3 = 5$.'),['dollar','dollar','dollar','math'])
assert.deepEqual(kinds('電壓 $V=IR$。\n$$\n Q = \\dot{m} C_p \\Delta T\n$$\n結束'),['math','display'])
assert.deepEqual(kinds('`$x$ ==code== [^id]`\n\n```text\n$$x$$\n[^id]: text\n```'),[])
assert.equal(marked.parse('a == b、==重點==與==**bold**==。==未完成').trim(),
  '<p>a == b、<mark>重點</mark>與<mark><strong>bold</strong></mark>。==未完成</p>')
assert.equal(marked.parse('==比較 `x==y` 和 ``a`==b``==，`==例子==`').trim(),
  '<p><mark>比較 <code>x==y</code> 和 <code>a`==b</code></mark>，<code>==例子==</code></p>')
assert.equal(marked.parse('==式 $a==b$，a == b 與 [參考](a==b.md)==').trim(),
  '<p><mark>式 <span data-mb="math">$a==b$</span>，a == b 與 <a href="a==b.md">參考</a></mark></p>')
assert.equal(marked.parse('==未完成 和 ==正常==').trim(),'<p>==未完成 和 <mark>正常</mark></p>')
assert.deepEqual(kinds('A[^1] B[^來源]\n\n[^1]: test\n[^來源]: Line 1\n    line 2\n\n    paragraph 2'),
  ['reference','reference','definition','definition'])
for(const [kind,raw,body] of [
  ['display',' $$\n\\frac{1}{2}\n$$  ','\\frac{1}{2}'],
  ['math','$x_i^2$','x_i^2'],
  ['definition','[^來源]:  紀錄\n    延伸','紀錄\n    延伸'],
  ['mermaid','  ~~~~Mermaid  \n    graph TD\n    A-->B\n  ~~~~','    graph TD\n    A-->B'],
  ['mermaid','```mermaid\nsequenceDiagram\n  A->>B: hi\n```','sequenceDiagram\n  A->>B: hi']
]){
  assert.deepEqual(kinds(raw),[kind])
  const {before,text,after}=Notation.parts(kind,raw)
  assert.equal(text,body)
  assert.equal(before+text+after,raw)
}
console.log('PASS · notation boundaries, currency, escaped dollars, code, footnotes, exact TeX and Mermaid delimiters')
