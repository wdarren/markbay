const $=id=>document.getElementById(id),icons={x:'M6 6l12 12M18 6L6 18',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',plus:'M12 4v16M4 12h16',folder:'M2 6q0-2 2-2h6l3 3h7q2 0 2 2v9q0 2-2 2H4q-2 0-2-2Z',file:'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6m-6 4h5',fold:'M7 9l5-5 5 5M7 15l5 5 5-5',right:'M9 6l6 6-6 6',down:'M6 9l6 6 6-6',more:'M5 12h.1M12 12h.1M19 12h.1',disk:'M5 4h14l3 10v6H2v-6ZM2 14h20m-5 3h1',help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3q-1 0-1 2m0 3h.1',side:'M3 4h18v16H3zM9 4v16',download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',pic:'M3 4h18v16H3zM3 17l6-6 4 4 3-3 5 5M16 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',undo:'M9 5l-6 6 6 6M3 11h11q7 0 7 8',redo:'M15 5l6 6-6 6M21 11H10q-7 0-7 8',list:'M8 6h13M8 12h13M8 18h13M3 6h.3M3 12h.3M3 18h.3',ol:'M9 6h12M9 12h12M9 18h12M3 4h1v5M2 15q3-4 3 0l-3 4h4',code:'M7 6l-6 6 6 6m10-12 6 6-6 6M14 4l-4 16',quote:'M4 6h6v7l-4 5M4 6v7h6M14 6h6v7l-4 5M14 6v7h6',trash:'M4 6h16M6 6l1 15h10l1-15M9 6V3h6v3'};
icons.addfolder=icons.folder+'M12 10v7m-3.5-3.5h7';const icon=k=>'<svg viewBox="0 0 24 24" style="vertical-align:middle;'+(k==='more'?'stroke-width:3':'')+'"><path d="'+icons[k]+'"/></svg>';
document.querySelectorAll('[data-i]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.i)));
const P=$('paper'),uid=()=>crypto.randomUUID(),esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');

const host=window.frameElement?.markbayHost||window.parent.FolioBridge
let nodes=host.notes(),id=host.current,range,drag,pic,timer,source=false,pendingNotice='',reading=false
const at=i=>nodes.find(n=>n.id===i),cur=()=>at(id),path=p=>p?p.replace(/\.md$/i,'').split('/'):[]
const media=new Map(host.names.map(n=>[n,null]))
const page=document.body
function assetURL(name){return media.get(name)?.url}
function imageName(type){
  return newImageName(cur().name,type,{has:name=>media.has(name)||host.imageTaken(name)})
}
function registerFile(name,blob){
  try{const url=host.addImage(name,blob);if(!url)return false;media.set(name,{url,blob});return true}
  catch(e){toast(e.message);return false}
}
function save(){
  if(cur().md!==undefined)host.update(cur().md)
  if(pendingNotice){toast(mbText('已暫存至 assets/')+pendingNotice.split('/').at(-1));pendingNotice=''}
}
function revealFile(name){host.reveal(name)}
function stats(){$('count').textContent=P.textContent.replace(/\s/g,'').length+mbText(' 字')}
$('cancelDlg').onclick=()=>$('dlg').close()
function toast(s){$('msg').textContent=s;$('msg').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('msg').hidden=true,3200)}
function change(e){
  if(source)return
  // Keep native paragraph splitting, selection and undo. Mark only the
  // boundary created by Enter between two top-level lines of ordinary text.
  if(e?.inputType==='insertParagraph'&&!e.isComposing){
    const line=directBlock(getSelection().anchorNode),prev=line?.previousElementSibling
    if(line?.matches('p,div')&&prev?.matches('p,div')){
      line.dataset.continuation='true'
    }
  }
  if(!e?.isComposing&&(e?.data?.match(/[\[\]]/u)||e?.inputType==='insertFromPaste'||e?.inputType==='insertReplacementText'||e?.inputType?.startsWith('history')))decorate(P,true)
  saveRich()
}
function ask(title,html,cb){$('heading').textContent=title;$('fields').innerHTML=html;$('form').onsubmit=e=>{e.preventDefault();if(cb($('val')?.value.trim())!==false)$('dlg').close()};$('dlg').showModal();$('val')?.select?.()}
function unpic(){pic?.classList.remove('on');pic=null;$('pictools').hidden=true}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#menu'))$('menu').hidden=true;if(!e.target.closest('#pictools,figure'))unpic()})
document.onkeydown=e=>{if(e.key==='Escape'){$('menu').hidden=true;unpic()}}
document.onselectionchange=()=>{let s=getSelection();if(s.rangeCount&&P.contains(s.anchorNode)&&P.contains(s.focusNode))range=s.getRangeAt(0).cloneRange()}
function restore(){
  P.focus({preventScroll:true})
  if(!range||!P.contains(range.startContainer)){range=document.createRange();range.selectNodeContents(P);range.collapse(false)}let s=getSelection();s.removeAllRanges();s.addRange(range)}
P.oninput=change;P.onclick=e=>{unpic();if(e.target.tagName==='IMG'){pic=e.target.closest('figure');if(!pic)return;pic.classList.add('on');let r=pic.getBoundingClientRect(),t=$('pictools');t.hidden=false;t.style.left=Math.max(0,r.left+(r.width-t.offsetWidth)/2)+'px';t.style.top=Math.max(4,r.top+8)+'px'}}
$('scroll').onscroll=unpic
function btn(parent,title,html,cb){let b=document.createElement('button');b.title=title;b.innerHTML=html;b.onmousedown=e=>e.preventDefault();b.onclick=cb;$(parent).append(b);return b}
for(let a of [40,70,100])btn('pictools',mbText('圖片寬度'),a+'%',()=>{pic.style.width=a+'%';change()})
btn('pictools',mbText('查看圖片檔案'),icon('folder'),()=>{const im=pic.querySelector('img');host.zoom(im.src,im.alt||im.dataset.file)})
btn('pictools',mbText('移除圖片'),icon('trash'),()=>ImageActions.remove(pic))
function choose(){$('files').click()}
for(let [k,n,h,v] of [['undo',mbText('復原')],['redo',mbText('重做')],[],['headingMenu'],['bold',mbText('粗體'),'<b>B</b>'],['italic',mbText('斜體'),'<em>I</em>'],['strikeThrough',mbText('刪除線'),'<s>S</s>'],['highlight',mbText('螢光標記'),'<b>A</b>'],[],['insertUnorderedList',mbText('項目符號'),icon('list')],['insertOrderedList',mbText('編號'),icon('ol')],['formatBlock',mbText('引用'),icon('quote'),'blockquote'],[],['pic',mbText('插入圖片'),icon('pic')+mbText(' 圖片')],['code',mbText('Markdown 編輯'),icon('code')+'<span>Markdown</span>']]){
if(k==='headingMenu'){
  $('bar').insertAdjacentHTML('beforeend','<select id="level" aria-label="'+mbText('段落與標題層級')+'" title="'+mbText('段落與標題層級')+'"><option value="p">'+mbText('段落')+'</option>'+[1,2,3,4,5,6].map(i=>'<option value="h'+i+'">'+mbText('標題 ')+i+'</option>').join('')+'</select>')
  const a=btn('bar',mbText('收合全部標題'),'<svg viewBox="0 0 24 24"><path d="M7 4l5 5 5-5M7 20l5-5 5 5"/></svg><span>'+mbText('收合全部')+'</span>',null)
  a.id='allSections'
  continue
}
if(!k){$('bar').insertAdjacentHTML('beforeend','<span class="sep"></span>');continue}
let b=btn('bar',n,h||icon(k),()=>{if(k==='code')return mode(!source);if(k==='pic')return choose();if(source)return sourceFormat(k);if(k==='highlight')return toggleHighlight();if((k==="undo"||k==="redo")&&ImageActions.history(k))return;restore();document.execCommand(k,false,v);change()});b.dataset.action=k;if(k==='code'){b.id='code';b.setAttribute('aria-label','Markdown')}}
$('paste').onclick=choose;$('files').onchange=async e=>{await insert([...e.target.files]);e.target.value=''}
async function insert(files){
  if(reading||!host.active())return
  const original=source,before=cur().md,prepared=[]
  for(const item of files){
    if(!/^image\/(png|jpeg|webp|gif)$/.test(item.type)){toast(mbText('支援 PNG、JPEG、WebP、GIF'));continue}
    const blob=await host.prepareImage(item)
    if(!allowFile(blob))return
    prepared.push(blob)
    const over=host.attachmentError(prepared)
    if(over)return toast(over)
  }
  if(!host.active()||before!==cur().md||source!==original)return toast(mbText('筆記已變更，請重新插入圖片。'))
  if(source)return sourceImages(prepared)
  restore()
  const block=directBlock(range.startContainer)
  if(block?.hasAttribute('data-collapsed'))toggleSection(block,false)
  for(const file of prepared){
    const r=range.cloneRange()
    if(!P.contains(r.startContainer))return
    const parent=r.startContainer.parentElement?.closest('figure')
    if(parent){r.setStartAfter(parent);r.collapse(true)}
    const selection=getSelection()
    selection.removeAllRanges();selection.addRange(r)
    const name=imageName(file.type)
    if(!registerFile(name,file))continue
    const url=assetURL(name)
    document.execCommand('insertHTML',false,'<figure contenteditable="false"><img data-file="'+esc(name)+'" src="'+url+'"></figure><p><br></p>')
    const fig=[...P.querySelectorAll('img[data-file]')].find(el=>el.dataset.file===name)?.closest('figure')
    if(!fig){toast(mbText('插入失敗，請點內文再試'));return}
    let next=fig.nextElementSibling
    if(!next||next.tagName!=='P'){
      next=document.createElement('p');next.innerHTML='<br>';fig.after(next)
    }
    range=document.createRange();range.setStart(next,0);range.collapse(true)
    restore();next.scrollIntoView({block:'nearest'})
    pendingNotice=name;change();revealFile(name)
  }
}
document.onpaste=e=>{if(reading)return;if(document.querySelector('dialog[open]')||e.target.closest('input,select'))return;let fs=[...e.clipboardData.files];if(fs.length){e.preventDefault();insert(fs)}else if(!source&&P.contains(e.target)){e.preventDefault();let t=e.clipboardData.getData('text/plain');if(!pasteCells(t))pasteText(t)}}
document.ondragover=e=>e.preventDefault();document.ondrop=e=>e.preventDefault()
for(const el of [P,$('src'),$('paste')]){
  el.ondragover=e=>{
    e.preventDefault()
    if(drag)return ImageActions.over(e)
    if(e.dataTransfer.types.includes('Files'))el.classList.add('over')
  }
  el.ondragleave=()=>el.classList.remove('over')
  el.ondrop=e=>{
    e.preventDefault();el.classList.remove('over')
    if(drag)return ImageActions.drop(e)
    if(!e.dataTransfer.files.length)return
    if(el===P){
      const r=document.caretRangeFromPoint?.(e.clientX,e.clientY)
      if(r&&P.contains(r.startContainer)){range=r;restore()}
    }
    insert([...e.dataTransfer.files])
  }
}

function allowFile(f){
  if(!/^image\/(jpeg|png|webp|gif)$/.test(f.type)||!f.size||f.size>10000000){
    toast(mbText('請使用 10 MB 以下的 PNG、JPG、WebP 或 GIF 圖片'));return false
  }
  return true
}
