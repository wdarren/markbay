'use strict'
const AssetLibrary=(()=>{
  const tr=(zh,en)=>mbText.isEnglish()?en:zh
  let previews
  function clear(){
    previews?.abort()
    previews=null
  }
  $('panel').addEventListener('close',clear)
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
      reviewed=snapshot()
      items=await Submission.bounded(signal,30000,tr('比對附件逾時，請重試。','Attachment scan timed out. Try again.'),
        s=>Knowledge.assetIndex(draft,session.graph(),s))
    }catch(e){
      if(current()){
        loading.remove();box.append(hint(e.message),hint(tr('索引或掃描未完成，圖片仍待確認，暫停清理。','Index or scan incomplete. Images await review. Cleanup paused.')),action(mbText('管理索引'),indexPanel))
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
    const unlinkedImage=i=>Knowledge.assetImage(i.f)&&!i.sources.length
    const confirmed=i=>unlinkedImage(i)&&!i.ambiguous&&!!i.origins?.size
    const pending=i=>unlinkedImage(i)&&!confirmed(i)
    const filters=[
      [tr('全部','All'),()=>true],[tr('重複','Duplicates'),duplicate],
      [tr('未找到引用','No known links'),orphan],[tr('共用','Shared'),i=>i.sources.length>1],
      [tr('引用不明','Ambiguous'),i=>i.ambiguous],[tr('圖片','Images'),i=>i.f.kind==='image'],
      [tr('文件','Documents'),i=>i.f.kind==='file'],
      [tr('孤兒圖片','Orphan images'),confirmed],[tr('待確認圖片','Images to check'),pending]
    ]
    summary.append(el('strong','',items.length+tr(' 個附件',' attachments')),el('span','',kb(items.reduce((n,i)=>n+i.f.size,0))))
    search.type='search';search.placeholder=tr('搜尋檔名或路徑','Search filename or path')
    search.setAttribute('aria-label',search.placeholder)
    filter.setAttribute('aria-label',tr('篩選附件','Filter attachments'))
    sort.setAttribute('aria-label',tr('排序','Sort'))
    const scan=el('div','assetScan'),progress=el('span'),more=action(tr('檢查 Git 歷史','Check Git history'),scanHistory)
    scan.append(progress,more);progress.setAttribute('aria-live','polite')
    let cursor=null,complete=sample,busy=false,checked=0,skipped=0,started=false
    function updateLabels(){
      for(const [i,[label,match]] of filters.entries()){
        const text=label+' · '+(match===confirmed&&!started&&!complete?'…':items.filter(match).length)
        if(!filter.options[i])filter.add(new Option(text,i))
        else filter.options[i].text=text
      }
    }
    function statusText(){
      return (complete?tr('已查完可用歷史','Finished available history'):tr('已檢查 '+checked+' 筆提交','Checked '+checked+' commits'))+
        (skipped?tr('，部分紀錄無法核對。',' · Some records unavailable.'):'')+
        tr('　僅列出可追溯至已刪筆記的圖片。',' · Only images traced to deleted notes qualify.')
    }
    async function scanHistory(){
      if(busy||complete||!current())return
      busy=started=true;more.disabled=true
      progress.textContent=tr('正在比對已刪除筆記…','Checking deleted notes…')
      try{
        const data=await Submission.bounded(signal,30000,tr('檢查逾時，請重試。','History check timed out. Retry.'),
          s=>api('history',{cursor},s))
        if(!current()||!scan.isConnected)return
        if(!unchanged(reviewed))throw Error(mbText('原文已變動，請重新檢查。'))
        Knowledge.traceImages(draft,items,data.history)
        checked+=data.checked;skipped+=data.skipped
        cursor=data.next;complete=!cursor
        more.textContent=tr('繼續往前查','Check earlier commits')
        progress.textContent=statusText()
        updateLabels();page=0;render()
      }catch(e){
        if(current())progress.textContent=e.message
      }finally{busy=false;more.disabled=false}
    }
    updateLabels()
    sort.add(new Option(tr('路徑','Path'),'path'));sort.add(new Option(tr('由大到小','Largest first'),'size'))
    tools.append(search,filter,sort)
    const nav=el('div','assetNav'),pages=el('span')
    nav.append(prev,pages,next)
    const move=action(mbText('移動至…'),()=>{clear();editPath([...selection],dirname([...selection][0]))},'primary')
    const remove=action(mbText('刪除'),()=>{
      if(!current()||!unchanged(reviewed))return block(mbText('原文已變動，請重新檢查。'))
      clear();confirmDeleteFiles([...selection])
    },'remove')
    const bulk=el('div','assetBulk'),label=el('label'),all=el('input'),scope=el('span'),outside=el('small')
    let found=[]
    all.type='checkbox'
    outside.setAttribute('aria-live','polite')
    label.append(all,scope);bulk.append(label,outside)
    // The query, not the visible page, defines the selection. Drop hidden picks.
    all.onchange=()=>{
      selection.clear()
      if(all.checked)for(const {f} of found)selection.add(f.path)
      selected()
    }
    const reset=action(tr('清除選取','Clear'),()=>{selection.clear();selected()})
    if(editable)footer.append(count,reset,move,remove)
    footer.append(nav)
    function selected(){
      if(!editable)return
      for(const box of rows.querySelectorAll('.assetLine input'))box.checked=selection.has(box.value)
      const hidden=selection.size-found.reduce((n,{f})=>n+Number(selection.has(f.path)),0)
      all.disabled=!found.length
      all.checked=!!found.length&&!hidden&&selection.size===found.length
      all.indeterminate=!all.checked&&selection.size>hidden
      scope.textContent=tr('全選篩選結果（'+found.length+'）','Select all results ('+found.length+')')
      outside.textContent=hidden?tr('另選了 '+hidden+' 個篩選外附件，全選會排除它們。',hidden+' selected outside these results. Select all to exclude them.'):''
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
          if(!unchanged(reviewed))throw Error(mbText('原文已變動，請重新檢查。'))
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
        check.type='checkbox';check.value=f.path
        check.setAttribute('aria-label',f.path)
        check.onchange=()=>{if(check.checked)selection.add(f.path);else selection.delete(f.path);selected()}
        line.append(check)
      }
      const detail=el('details'),heading=el('summary')
      const stats=[kb(f.size),sources.length+tr(' 篇引用',' linked notes')]
      if(confirmed(item))stats.push(tr('孤兒圖片','Orphan image'))
      else if(pending(item))stats.push(tr('待確認','Needs review'))
      if(ambiguous)stats.push(tr('引用不明','Ambiguous'))
      if(duplicate(item))stats.push(tr('相同內容 ×','Identical ×')+item.group.length)
      heading.append(el('span','',f.path),el('small','',stats.join(' · ')))
      detail.append(heading)
      for(const path of item.origins||[])detail.append(el('small','copyPath',tr('原筆記　','Deleted note · ')+path))
      detail.ontoggle=()=>{
        if(!detail.open||detail.dataset.loaded)return
        detail.dataset.loaded='1'
        for(const path of sources)detail.append(button(path,()=>{$('panel').close();go(path)},'note','option'))
        if(duplicate(item))for(const copy of item.group)if(copy!==item)detail.append(el('small','copyPath','= '+copy.f.path))
        if(!sources.length&&!confirmed(item)&&!duplicate(item))detail.append(hint(tr('未找到明確的筆記引用。','No confirmed note links.')))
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
      scan.hidden=match!==confirmed&&match!==pending
      more.hidden=complete
      if(!scan.hidden&&!busy&&!started)progress.textContent=complete?statusText():tr('零引用不代表原筆記已刪除。','An unlinked file may have never belonged to a note.')
      found=items.filter(i=>match(i)&&key(i.f.path).includes(q))
      found.sort((a,b)=>(sort.value==='size'?b.f.size-a.f.size:0)||a.f.path.localeCompare(b.f.path))
      const n=Math.max(1,Math.ceil(found.length/size))
      pages.textContent=(page+1)+' / '+n
      prev.disabled=!page;next.disabled=page+1>=n;nav.hidden=n===1
      rows.replaceChildren(...found.slice(page*size,(page+1)*size).map(row));rows.scrollTop=0
      if(!found.length)rows.append(hint(mbText('找不到符合的檔案')))
      selected();thumbnails(rows)
    }
    search.oninput=sort.onchange=()=>{page=0;render()}
    filter.onchange=()=>{
      page=0
      if(filters[filter.value][1]===confirmed){
        selection.clear()
        if(!started)scanHistory()
      }
      render()
    }
    section.append(summary,tools,hint(tr('引用依現有索引判斷。刪除前請另查 HTML、外掛及外部引用。','Check HTML, plugins and external references before deleting. Counts cover indexed note links.')))
    section.append(scan)
    if(editable)section.append(bulk)
    section.append(rows,footer)
    box.append(section);render()
  }
  return {open,clear}
})()
