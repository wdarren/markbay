'use strict'
// Each push has its own lifetime. A late resolution from a stalled browser
// read must never resume an upload or change the UI of a later attempt.
const Submission=(()=>{
  const readMs=10_000,requestMs=120_000
  function bounded(parent,ms,timeout,task){
    parent.throwIfAborted()
    const scope=new AbortController()
    let timer,stop
    const interrupted=new Promise((_,reject)=>{
      stop=()=>{
        const reason=parent.aborted?parent.reason:Error(timeout)
        reject(reason)
        scope.abort(reason)
      }
      parent.addEventListener('abort',stop,{once:true})
      timer=setTimeout(stop,ms)
    })
    const run=Promise.resolve().then(()=>{
      scope.signal.throwIfAborted()
      return task(scope.signal)
    })
    return Promise.race([run,interrupted]).finally(()=>{
      clearTimeout(timer)
      parent.removeEventListener('abort',stop)
    })
  }
  function readFile(blob,signal){
    return new Promise((resolve,reject)=>{
      const reader=new FileReader()
      reader.onload=()=>resolve(reader.result)
      reader.onerror=()=>reject(reader.error)
      reader.onabort=()=>reject(signal.reason||Error('abort'))
      signal.addEventListener('abort',()=>reader.abort(),{once:true})
      reader.readAsArrayBuffer(blob)
    })
  }
  function encode(bytes){
    if(bytes.toBase64)return bytes.toBase64()
    // Keep argument counts small. Only the last chunk may need padding.
    let out=''
    for(let i=0;i<bytes.length;i+=24576)
      out+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)))
    return out
  }
  async function read(blob,path,signal,showFallback){
    const failure=mbText('無法讀取附件「{0}」。請保留分頁，檢查或重新加入該檔案。',path)
    const timeout=mbText('讀取附件「{0}」逾時。請保留分頁，檢查或重新加入該檔案。',path)
    const attempt=async read=>{
      const buffer=await bounded(signal,readMs,timeout,s=>read(blob,s))
      signal.throwIfAborted()
      if(!buffer||!blob.size||buffer.byteLength!==blob.size)throw Error(failure)
      return new Uint8Array(buffer)
    }
    try{return await attempt(readFile)}
    catch{
      signal.throwIfAborted()
      showFallback()
      // Read locally through a different browser API. No network request.
      try{return await attempt(value=>new Response(value).arrayBuffer())}
      catch(e){
        signal.throwIfAborted()
        throw Error(e?.message===timeout?timeout:failure)
      }
    }
  }
  function progress(box,cancel){
    const view=el('section','usage submitProgress'),label=el('strong'),meter=el('progress'),detail=el('div')
    const stop=action(mbText('取消提交'),cancel)
    view.setAttribute('role','status')
    view.setAttribute('aria-atomic','true')
    view.append(label,meter,detail)
    box.append(view)
    addActions(box,stop)
    const update=(title,info='',done=0,total=0)=>{
      label.textContent=title
      detail.textContent=info
      meter.setAttribute('aria-label',title)
      if(total){meter.max=total;meter.value=done}
      else meter.removeAttribute('value')
    }
    return {update,waiting(){
      stop.textContent=mbText('停止等待')
      update(mbText('正在提交至 GitHub'),mbText('已送出提交請求。停止等待不會撤回已送出的提交。'))
    }}
  }
  // Hold at most one batch. Only validated receipts count as uploaded.
  async function upload(uploads,data,signal,update,verify){
    const files=[...uploads.values()],total=files.length,start=Date.now()
    for(let offset=0;offset<total;){
      if(total>64&&offset){
        const wait=start+offset*1000-Date.now()
        if(wait>0){
          update(mbText('等待下一批附件'),mbText('已傳送 {0} / {1}',offset,total),offset,total)
          await new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>{signal.removeEventListener('abort',stop);resolve()},wait)
            const stop=()=>{clearTimeout(timer);reject(signal.reason)}
            signal.addEventListener('abort',stop,{once:true})
          })
        }
      }
      const startAt=offset,items=[]
      let bytes=0
      while(items.length<8&&offset<total){
        signal.throwIfAborted()
        const {blob,change}=files[offset]
        if(bytes+blob.size>10_000_000)break
        // Each file advances the meter once for reading and once for its receipt.
        const show=title=>update(mbText(title,offset+1,total),change.to,offset+startAt,2*total)
        show('正在讀取附件 {0} / {1}')
        const buffer=await read(blob,change.to,signal,()=>show('改用替代方式讀取附件 {0} / {1}'))
        items.push({to:change.to,content:encode(buffer)})
        bytes+=blob.size;offset++
      }
      if(!items.length)throw problem('too_large')
      verify()
      const title=items.length===1?mbText('正在傳送附件 {0} / {1}',offset,total):
        mbText('正在傳送第 {0}–{1} 個附件，共 {2} 個',startAt+1,offset,total)
      update(title,mbText('已傳送 {0} / {1}',startAt,total),offset+startAt,2*total)
      const result=await bounded(signal,requestMs,mbText('傳送附件逾時。請檢查連線後再試。'),
        s=>api('attachments',{base:data.base,confirm:data.confirm,items},s))
      signal.throwIfAborted()
      if(result.receipts?.length!==items.length)throw problem('tool_error')
      for(const [i,item] of items.entries()){
        const receipt=result.receipts[i],{blob,change}=uploads.get(item.to)
        if(!/^[0-9a-f]{40}$/.test(receipt?.sha)||!receipt.proof||receipt.size!==blob.size)throw problem('tool_error')
        change.receipt=receipt
      }
    }
  }
  return {bounded,progress,upload,requestMs}
})()
