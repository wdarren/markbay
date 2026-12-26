// Wikilinks and local Markdown links. Index each note only after it changes.
const references=new WeakMap()
const wikiPattern=/\[\[([^\]\n[]+?)\]\]/g
icons.link='M10 13a5 5 0 0 0 7 .5l3-3a5 5 0 0 0-7-7l-1.5 1.5M14 11a5 5 0 0 0-7-.5l-3 3a5 5 0 0 0 7 7l1.5-1.5'
function decorate(root,live=false){
  if(live){
    // Browser and IME edits may leave adjacent text nodes inside a caption.
    for(const c of root.querySelectorAll('figcaption'))if(c.textContent.includes('[['))c.normalize()
  }
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
  const pieces=[]
  while(walker.nextNode()){
    const t=walker.currentNode
    if(t.data.includes('[[')&&t.data.includes(']]')&&!t.parentElement?.closest('pre,code,a,[data-wiki],[data-missing]'))pieces.push(t)
  }
  for(const node of pieces){
    const sel=getSelection(),active=live&&sel.anchorNode===node&&sel.isCollapsed
    const at=active?sel.anchorOffset:-1
    let pos=0,cursor
    const f=document.createDocumentFragment()
    function appendText(end){
      const t=document.createTextNode(node.data.slice(pos,end));f.append(t)
      if(at>=pos&&at<=end)cursor=[t,at-pos]
    }
    for(const m of node.data.matchAll(wikiPattern)){
      const raw=m[1].trim()
      if(!raw.split('|')[0].trim()||m.index&&node.data[m.index-1]==='\\')continue
      appendText(m.index)
      const link=document.createElement('span')
      link.dataset.wiki=raw
      const [target,label]=raw.split('|')
      link.textContent=label||target.split('/').at(-1)
      link.contentEditable='false'
      link.title=mbText('開啟 ')+target
      link.tabIndex=0;link.setAttribute('role','link')
      f.append(link)
      pos=m.index+m[0].length
    }
    if(!pos)continue
    appendText(node.data.length)
    node.replaceWith(f)
    if(cursor){sel.collapse(...cursor);range=sel.getRangeAt(0).cloneRange()}
  }
}
const normalize=s=>s.normalize('NFC').toLowerCase().trim().replace(/\.md$/,'')
P.addEventListener('compositionend',()=>{decorate(P,true);change()})
function linkDialog(){
  const keep=range?.cloneRange()
  const candidates=nodes.filter(n=>n.html!==undefined&&n!==cur())
  if(!candidates.length)return toast(mbText('請先新增其他筆記'))
  ask(mbText('插入筆記連結'),'<input id="val" placeholder="'+mbText('搜尋筆記')+'" aria-label="'+mbText('搜尋連結目標')+'"><select id="noteChoice" aria-label="'+mbText('連結目標')+'" size="6" required></select><input id="alias" aria-label="'+mbText('顯示文字')+'" placeholder="'+mbText('顯示文字（選填）')+'">',()=>{
    const target=at($('noteChoice').value)
    if(!target)return false
    const label=$('alias').value.trim()||target.name
    $('dlg').close()
    if(source)bodyCursor()
    insertNoteLink(target,label,keep)
  })
  const filter=()=>{
    const list=$('noteChoice')
    list.replaceChildren()
    for(const n of candidates){
      const full=path(n.id).join(' / ')
      if(!normalize(full).includes(normalize($('val').value)))continue
      list.add(new Option(full,n.id))
    }
    list.selectedIndex=0
  }
  $('val').oninput=filter
  filter()
}
const linkBtn=btn('bar',mbText('插入筆記連結'),icon('link'),linkDialog)
linkBtn.setAttribute('aria-label',linkBtn.title)
$('code').before(linkBtn)

// Front matter remains literal until an explicit property edit. CORE_SCHEMA
// keeps local dates as written and does not construct executable YAML types.
const yamlOpts={schema:jsyaml.CORE_SCHEMA,lineWidth:-1,noCompatMode:true}
function parseProps(text){
  if(text.length>40000||/(?:^|\s)[&*][\w-]+/.test(text))throw Error(mbText('複雜 YAML 請用 Markdown 編輯。'))
  const value=jsyaml.load(text,yamlOpts)??{}
  if(typeof value!=='object'||Array.isArray(value))throw Error(mbText('屬性最上層需要鍵名與數值。'))
  return value
}
function displayValue(val){
  if(typeof val==='object'&&val!==null)return jsyaml.dump(val,{...yamlOpts,flowLevel:0}).trim()
  if(val===null)return 'null'
  if(typeof val==='string'&&(!val||/[\r\n]|^['"[\]{}#&*!>|%@]/.test(val)))return JSON.stringify(val)
  if(typeof val==='string'){
    try{if(typeof jsyaml.load(val,yamlOpts)!=='string')return JSON.stringify(val)}catch{return JSON.stringify(val)}
  }
  return String(val)
}
function renderMeta(){
  const panel=$('meta'),{header,yaml}=splitDoc(cur().md||'')
  panel.replaceChildren();panel.hidden=source||!header
  if(panel.hidden)return
  const edit=btn('meta',mbText('編輯 YAML 屬性'),icon('file')+'<b>'+mbText('屬性')+'</b><small>YAML</small><span class="grow"></span><span>'+mbText('編輯')+'</span>',editProps)
  edit.className='meta-head'
  try{
    const props=parseProps(yaml)
    for(const [k,v] of Object.entries(props)){
      const line=document.createElement('button')
      line.className='property'
      const name=document.createElement('span')
      name.textContent=k;line.append(name)
      const values=document.createElement('span')
      for(const value of Array.isArray(v)?v:[v]){
        const chip=document.createElement('span')
        chip.textContent=typeof value==='string'?value:displayValue(value)
        if(Array.isArray(v))chip.className='pill'
        values.append(chip)
      }
      if(!values.textContent)values.textContent='—'
      line.append(values);line.onclick=editProps;panel.append(line)
    }
  }catch{panel.append(mbText('YAML 格式有誤，點「編輯」查看。'))}
}
function editProps(){
  const doc=splitDoc(noteText(cur()))
  let rawMode=false

  ask(mbText('編輯 YAML 屬性'),'<div id="propEditor"><div class="line"><button type="button" id="asFields">'+mbText('欄位')+'</button><button type="button" id="asYAML">'+mbText('YAML 原始碼')+'</button></div><div id="editing"><div id="pairs"></div><button type="button" id="addProp">'+icon('plus')+mbText('新增屬性')+'</button><div class="small">'+mbText('清單可輸入 [攝影, 旅行]，日期可用 2026-12-25。')+'</div></div><textarea id="rawYaml" spellcheck="false" aria-label="'+mbText('YAML 原始碼')+'" hidden></textarea><div id="yamlError" role="alert"></div></div>',()=>{
    try{
      let yaml=rawMode?$('rawYaml').value:fieldsYaml()
      const pasted=splitDoc(yaml)
      if(pasted.header&&!pasted.body.trim())yaml=pasted.yaml
      parseProps(yaml)
      const prefix=yaml.trim()?'---\n'+yaml.trimEnd()+'\n---\n':''
      if(source){
        expandSource()
        applySource(prefix+doc.body)
      }else{
        cur().md=prefix+doc.body
        renderMeta();save()
      }
    }catch(e){showError(e);return false}
  })
  const raw=$('rawYaml'),pairs=$('pairs')
  const showError=e=>{$('yamlError').textContent=e.mark?mbText('請檢查 YAML 格式，第 {0} 行。{1}',e.mark.line+1,e.reason||e.message):mbText('請檢查 YAML 格式。{0}',e.reason||e.message)}
  function row(k='',v=''){
    const item=document.createElement('div')
    item.className='line field-row'
    item.innerHTML='<input aria-label="'+mbText('屬性名稱')+'" placeholder="'+mbText('屬性名稱')+'"><input aria-label="'+mbText('屬性值')+'" placeholder="'+mbText('輸入值')+'"><button type="button" title="'+mbText('刪除屬性')+'" aria-label="'+mbText('刪除屬性')+'">'+icon('x')+'</button>'
    item.children[0].value=k;item.children[1].value=v
    item.lastElementChild.onclick=()=>item.remove()
    pairs.append(item)
    return item
  }
  let original=[]
  function fieldsYaml(){
    const vals=[...pairs.children].map(r=>[r.children[0].value.trim(),r.children[1].value.trim()])
    if(JSON.stringify(vals)===JSON.stringify(original))return raw.value
    const data=Object.create(null)
    for(const [k,v] of vals){
      if(!k&&!v)continue
      if(!k)throw Error(mbText('請填寫屬性名稱。'))
      if(Object.hasOwn(data,k))throw Error(mbText('屬性名稱重複了。'))
      let val=v
      if(/^(?:tags|aliases|cssclasses)$/i.test(k)&&!/^[[{"']/.test(v))val=v.split(/[,，]/).map(s=>s.trim()).filter(Boolean)
      else if(/^[[{"']|^(?:true|false|null|~|[-+]?\d+\.?\d*)$/i.test(v))val=jsyaml.load(v,yamlOpts)
      data[k]=val
    }
    return Object.keys(data).length?jsyaml.dump(data,yamlOpts):''
  }
  function tab(rawOn){
    rawMode=rawOn
    $('editing').hidden=rawOn;raw.hidden=!rawOn
    $('asFields').classList.toggle('sel',!rawOn)
    $('asYAML').classList.toggle('sel',rawOn)
    $('yamlError').textContent=''
  }
  function toFields(){
    try{
      const pasted=splitDoc(raw.value)
      if(pasted.header&&!pasted.body.trim())raw.value=pasted.yaml
      const props=parseProps(raw.value)
      const list=Object.entries(props).map(([k,v])=>[k,displayValue(v)])
      pairs.replaceChildren()
      original=list.length?list:[['','']]
      for(const [k,v] of original)row(k,v)
      tab(false)
    }catch(e){tab(true);showError(e)}
  }
  raw.value=doc.yaml
  $('asYAML').onclick=()=>{
    if(rawMode)return
    try{raw.value=fieldsYaml();tab(true);raw.focus()}catch(e){showError(e)}
  }
  $('asFields').onclick=()=>{if(rawMode)toFields()}
  $('addProp').onclick=()=>row().firstElementChild.focus()
  toFields()
  if(!rawMode)pairs.firstElementChild.firstElementChild.focus()
}
$('properties').onclick=editProps
