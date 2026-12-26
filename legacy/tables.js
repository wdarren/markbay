icons.grid='M3 4h18v16H3zM3 9h18M3 14h18M9 9v11m6-11v11'
const tableBtn=btn('bar',mbText('插入表格'),icon('grid')+'<span>'+mbText('表格')+'</span>',insertTable)
$('code').before(tableBtn)
let cell=null
const tablePanel=$('cellTools')
tableBtn.dataset.action='table'
function insertTable(){
  if(!source&&cell&&P.contains(cell))return toast(mbText('請在表格外選擇插入位置'))
  const keep=range?.cloneRange()
  ask(mbText('插入表格'),'<div class="line table-size"><label>'+mbText('欄數')+'<input type="number" id="cols" min="1" max="20" value="3" required></label><label>'+mbText('資料列數')+'<input type="number" id="rows" min="1" max="100" value="2" required></label></div><p class="small">'+mbText('另加一列欄位標題。用 Tab 移到下一格。')+'</p>',()=>{
    const cols=+$('cols').value,rows=+$('rows').value
    const line=f=>'| '+Array.from({length:cols},(_,i)=>f(i)).join(' | ')+' |'
    const md=[line(i=>mbText('欄位 ')+(i+1)),line(()=>'---'),...Array(rows).fill(line(()=>''))].join('\n')
    $('dlg').close()
    if(source)return insertBlock(md)
    range=keep;restore()
    const table=renderMD(md).content.querySelector('table')
    const block=directBlock(range.startContainer)
    const after=document.createElement('p');after.innerHTML='<br>'
    if(block?.matches('p,div,h1,h2,h3,h4,h5,h6')&&block.contains(range.endContainer)){
      if(!range.collapsed)range.deleteContents()
      const tail=range.cloneRange();tail.setEnd(block,block.childNodes.length)
      const piece=tail.extractContents()
      if(piece.textContent||piece.querySelector('img'))after.replaceChildren(piece)
      block.after(table,after)
      if(!block.textContent&&!block.querySelector('img'))block.remove()
    }else if(block)block.after(table,after)
    else{range.insertNode(table);table.after(after)}
    change()
    focusCell(table.rows[0].cells[0],true)
  })
}
function displayCell(c){
  cell=c
  tablePanel.hidden=!cell||source
  if(!cell)return
  $('location').textContent=mbText('第 {0} 列 · 第 {1} 欄',c.parentElement.rowIndex+1,c.cellIndex+1)
  $('removeCol').disabled=c.parentElement.cells.length<=1
  $('removeRow').disabled=c.parentElement.rowIndex===0||c.closest('table').rows.length<=2
}
function focusCell(c,select=false){
  if(!c)return
  const r=document.createRange()
  r.selectNodeContents(c)
  if(!select)r.collapse(false)
  range=r;restore()
  displayCell(c.closest('td,th'))
  c.scrollIntoView({block:'nearest',inline:'nearest'})
}
function addRow(t,index){
  const body=t.tBodies[0]||t.createTBody(),r=body.insertRow(index)
  for(const _ of t.rows[0].cells)r.insertCell().innerHTML='<br>'
  return r
}
function addCol(t,index){
  for(const r of t.rows){
    const c=document.createElement(r.rowIndex?'td':'th')
    c.innerHTML='<br>';r.insertBefore(c,r.cells[index]||null)
  }
}
function editGrid(op){
  if(!cell||source||!P.contains(cell))return
  const t=cell.closest('table')
  let row=cell.parentElement.rowIndex,col=cell.cellIndex
  switch(op){
    case 'down':addRow(t,row);row++;break
    case 'right':addCol(t,++col);break
    case 'removeCol':for(const r of t.rows)r.deleteCell(col);col=Math.min(t.rows[0].cells.length-1,col);break
    case 'removeRow':t.deleteRow(row);row=Math.min(t.rows.length-1,row);break
    case 'removeTable':{
      ask(mbText('刪除表格？'),'<p>'+mbText('這個表格的所有內容都會移除。')+'</p>',()=>{
        const p=document.createElement('p');p.innerHTML='<br>'
        t.replaceWith(p);$('dlg').close();displayCell(null);change();focusCell(p)
      });return
    }
  }
  change();focusCell(t.rows[row].cells[col])
}
tablePanel.innerHTML='<span id="location"></span>'
for(const [key,title] of [['down',mbText('下方加列')],['right',mbText('右側加欄')],['removeRow',mbText('刪除列')],['removeCol',mbText('刪除欄')],['removeTable',mbText('刪除表格')]]){
  const b=btn('cellTools',title,(key==='removeTable'?icon('trash'):key.startsWith('remove')?'− ':icon('plus'))+title,()=>editGrid(key))
  b.id=key
}
function activeCell(){
  const sel=getSelection(),a=sel.anchorNode
  return !source&&!reading&&a&&P.contains(a)?(a.nodeType===1?a:a.parentElement)?.closest('td,th'):null
}
document.addEventListener('selectionchange',()=>{
  if(document.querySelector('dialog[open]'))return
  displayCell(activeCell())
})
P.addEventListener('click',e=>displayCell(e.target.closest('td,th')))
P.addEventListener('keydown',e=>{
  const c=activeCell()
  if(!c||e.isComposing||!['Tab','Enter'].includes(e.key))return
  e.preventDefault()
  const t=c.closest('table'),w=t.rows[0].cells.length
  let i=c.parentElement.rowIndex*w+c.cellIndex+(e.key==='Enter'?w:1)*(e.shiftKey?-1:1)
  if(i<0)i=0
  if(i>=t.rows.length*w){addRow(t,-1);change()}
  focusCell(t.rows[Math.floor(i/w)].cells[i%w],true)
})
function pasteCells(text){
  const c=activeCell()
  if(!c||!text.includes('\t'))return false
  const t=c.closest('table'),a=c.parentElement.rowIndex,b=c.cellIndex
  const rows=text.replace(/\r/g,'').replace(/\n$/,'').split('\n').map(l=>l.split('\t'))
  const w=b+Math.max(...rows.map(r=>r.length))
  if(w>100||rows.length>2000){toast(mbText('請分批貼上較小範圍的表格'));return true}
  while(t.rows[0].cells.length<w)addCol(t,t.rows[0].cells.length)
  while(t.rows.length<a+rows.length)addRow(t,-1)
  rows.forEach((r,i)=>r.forEach((v,j)=>{
    const el=t.rows[a+i].cells[b+j];el.textContent=v
    if(!v)el.append(document.createElement('br'))
  }))
  decorate(P)
  change();focusCell(c)
  return true
}
