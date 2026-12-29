'use strict'
const AssetLibrary=(()=>{
  const tr=(zh,en)=>mbText.isEnglish()?en:zh
  let previews
  function clear(){
    previews?.abort()
    previews=null
  }
  $('panel').addEventListener('close',clear)
  $('assetManager').onclick=()=>open()
  // A bounded queue fetches thumbnails for the current page only.
  function thumbnails(root){
    clear()
    const ctrl=previews=new AbortController(),signal=ctrl.signal
    const urls=[],queue=[]
    let running=0
    const observer=new IntersectionObserver(entries=>{
      for(const e of entries)if(e.isIntersecting){
        observer.unobserve(e.target);queue.push(e.target)
      }
      pump()
    },{root,rootMargin:'80px'})
    signal.addEventListener('abort',()=>{
      observer.disconnect()
      for(const url of urls)URL.revokeObjectURL(url)
    },{once:true})
    function pump(){
      while(!signal.aborted&&queue.length&&running<2){
        const b=queue.shift(),f=db.exact.get(b.title)
        running++
        getFile(f,signal).then(blob=>{
          if(signal.aborted||!(blob instanceof Blob)||blob.size!==f.size)return
          const img=el('img'),url=URL.createObjectURL(blob)
          urls.push(url);img.alt=basename(f.path);img.src=url
          b.replaceChildren(img);b.disabled=false;b.onclick=()=>openZoom(url,f.path)
        }).catch(()=>{}).finally(()=>{running--;pump()})
      }
    }
    for(const b of root.querySelectorAll('.assetThumb.picture'))observer.observe(b)
  }
  async function open(){
    if(!indexSession||working||updating)return
    const session=indexSession,draft=work,box=modal(mbText('附件管理')),signal=job()
    const loading=hint(mbText('確認索引與檔案中…'))
    box.append(loading)
    const current=()=>!signal.aborted&&session===indexSession&&draft===work&&$('panel').open
    let items,reviewed
    try{
      await session.ensure()
      if(!current())return
      reviewed=snapshot()
      items=await Submission.bounded(signal,30000,tr('比對附件逾時，請重試。','Attachment scan timed out. Try again.'),
        s=>Knowledge.assetIndex(draft,session.graph(),s))
    }catch(e){
      if(current()){
        loading.remove();box.append(hint(e.message),action(mbText('管理索引'),indexPanel))
      }
      return
    }
    if(!current()||!loading.isConnected)return
    loading.remove()
    const editable=canEdit()&&!blocking&&!pendingHead
    const section=el('section','assetList'),tools=el('div','assetTools'),summary=el('div','assetSummary')
    const search=el('input','control'),filter=el('select','control'),sort=el('select','control')
    const rows=el('div','assetRows'),footer=el('div','assetButtons'),selection=new Set()
    const count=el('span'),prev=action('‹',()=>{page--;render()}),next=action('›',()=>{page++;render()})
    prev.title=tr('上一頁','Previous page');next.title=tr('下一頁','Next page')
    let page=0
    const size=30
    const duplicate=i=>i.group.length>1,orphan=i=>!i.ambiguous&&!i.sources.length
    const filters=[
      [tr('全部','All'),()=>true],[tr('重複','Duplicates'),duplicate],
      [tr('未找到引用','No known links'),orphan],[tr('共用','Shared'),i=>i.sources.length>1],
      [tr('引用不明','Ambiguous'),i=>i.ambiguous],[tr('圖片','Images'),i=>i.f.kind==='image'],
      [tr('文件','Documents'),i=>i.f.kind==='file']
    ]
    summary.append(el('strong','',items.length+tr(' 個附件',' attachments')),el('span','',kb(items.reduce((n,i)=>n+i.f.size,0))))
    search.type='search';search.placeholder=tr('搜尋檔名或路徑','Search filename or path')
    search.setAttribute('aria-label',search.placeholder)
    filter.setAttribute('aria-label',tr('篩選附件','Filter attachments'))
    sort.setAttribute('aria-label',tr('排序','Sort'))
    for(const [i,[label,match]] of filters.entries())filter.add(new Option(label+' · '+items.filter(match).length,i))
    sort.add(new Option(tr('路徑','Path'),'path'));sort.add(new Option(tr('由大到小','Largest first'),'size'))
    tools.append(search,filter,sort)
    const nav=el('div','assetNav'),pages=el('span')
    nav.append(prev,pages,next)
    const move=action(mbText('移動至…'),()=>{clear();editPath([...selection],dirname([...selection][0]))},'primary')
    const remove=action(mbText('刪除'),()=>{clear();confirmDeleteFiles([...selection])},'remove')
    const reset=action(tr('清除選取','Clear'),()=>{selection.clear();render()})
    if(editable)footer.append(count,reset,move,remove)
    footer.append(nav)
    function selected(){
      count.textContent=mbText('已選 {0} 個檔案',selection.size)
      move.disabled=remove.disabled=reset.disabled=!selection.size
    }
    function merge(item){
      clear()
      const preview=modal(tr('合併重複附件','Merge duplicates'))
      preview.append(hint(tr('選擇保留的檔案，其他相同內容的檔案將列入刪除。','Choose the file to keep. Other identical copies will be marked for deletion.')))
      const keep=el('select','control'),info=el('div','mergeInfo')
      keep.setAttribute('aria-label',tr('保留檔案','File to keep'))
      const group=item.group
      group.forEach(({f},i)=>keep.add(new Option(f.path,i)))
      keep.value=group.indexOf(item)
      preview.append(keep,info)
      let plan
      const apply=action(mbText('套用至草稿'),()=>{
        if(!current()||working||updating||!canEdit()||!plan)return
        if(!unchanged(reviewed))return block(mbText('原文已變動，請重新檢查。'))
        try{
          draft.removeFiles(plan.paths,plan.edits)
          $('panel').close();sync();reopen(plan.paths.includes(active)?group[keep.value].f.path:active)
          toast(tr('已暫存合併，請核對變更。','Merge staged. Review Changes.'))
        }catch(e){block(e.message)}
      },'primary')
      addActions(preview,action(mbText('取消'),open),apply)
      async function check(){
        plan=null;apply.disabled=true;keep.disabled=true
        info.replaceChildren(hint(mbText('確認索引與檔案中…')))
        try{
          for(const path of new Set(group.flatMap(i=>i.sources))){
            await getFile(db.exact.get(path),signal)
            if(!current()||!info.isConnected)return
          }
          plan=Knowledge.mergePlan(draft,group[keep.value])
          info.replaceChildren(el('strong','',tr('保留　','Keep · ')+group[keep.value].f.path))
          for(const path of plan.paths)info.append(el('div','confirmRow',tr('刪除　','Delete · ')+path))
          info.append(hint(tr('更新連結的筆記','Notes to update')+' · '+plan.edits.length))
          for(const {f} of plan.edits)info.append(el('div','confirmRow',f.path))
          apply.disabled=false
        }catch(e){if(current())info.replaceChildren(hint(e.message))}
        finally{keep.disabled=false}
      }
      keep.onchange=check;check()
    }
    function row(item){
      const {f,sources,ambiguous}=item
      const line=el('div','assetLine'),thumb=button('',null,f.kind,'assetThumb')
      thumb.disabled=true;thumb.title=f.path
      if(f.kind==='image')thumb.classList.add('picture')
      if(editable){
        const check=el('input')
        check.type='checkbox';check.checked=selection.has(f.path)
        check.setAttribute('aria-label',f.path)
        check.onchange=()=>{if(check.checked)selection.add(f.path);else selection.delete(f.path);selected()}
        line.append(check)
      }
      const detail=el('details'),heading=el('summary')
      const stats=[kb(f.size),sources.length+tr(' 篇引用',' linked notes')]
      if(ambiguous)stats.push(tr('引用不明','Ambiguous'))
      if(duplicate(item))stats.push(tr('相同內容 ×','Identical ×')+item.group.length)
      heading.append(el('span','',f.path),el('small','',stats.join(' · ')))
      detail.append(heading)
      detail.ontoggle=()=>{
        if(!detail.open||detail.childElementCount>1)return
        for(const path of sources)detail.append(button(path,()=>{$('panel').close();go(path)},'note','option'))
        if(duplicate(item))for(const copy of item.group)if(copy!==item)detail.append(el('small','copyPath','= '+copy.f.path))
        if(!sources.length&&!duplicate(item))detail.append(hint(tr('未找到明確的筆記引用。','No confirmed note links.')))
      }
      line.append(thumb,detail)
      if(editable){
        const actions=el('div','assetActions')
        actions.append(action(tr('改名','Rename'),()=>{clear();editPath(f.path)}))
        if(duplicate(item))actions.append(action(tr('合併','Merge'),()=>merge(item)))
        line.append(actions)
      }
      return line
    }
    function render(){
      const q=key(search.value.trim()),match=filters[filter.value][1]
      const found=items.filter(i=>match(i)&&key(i.f.path).includes(q))
      found.sort((a,b)=>(sort.value==='size'?b.f.size-a.f.size:0)||a.f.path.localeCompare(b.f.path))
      const n=Math.max(1,Math.ceil(found.length/size))
      pages.textContent=(page+1)+' / '+n
      prev.disabled=!page;next.disabled=page+1>=n;nav.hidden=n===1
      rows.replaceChildren(...found.slice(page*size,(page+1)*size).map(row));rows.scrollTop=0
      if(!found.length)rows.append(hint(mbText('找不到符合的檔案')))
      selected();thumbnails(rows)
    }
    search.oninput=filter.onchange=sort.onchange=()=>{page=0;render()}
    section.append(summary,tools,hint(tr('引用依現有索引判斷。刪除前請另查 HTML、外掛及外部引用。','Check HTML, plugins and external references before deleting. Counts cover indexed note links.')),rows,footer)
    box.append(section);render()
  }
  return {open,clear}
})()
