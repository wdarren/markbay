// A browser-only transfer. No vault session, proxy or HTML is sent to the source.
self.onmessage=async({data:{url,kind}})=>{
  try{
    const u=new URL(url)
    if(u.protocol!=='https:'||u.username||u.password||u.origin===location.origin)throw Error()
    const max=kind==='pdf'?26000000:10000000
    const response=await fetch(u,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'})
    if(!response.ok||!response.body||Number(response.headers.get('Content-Length'))>max)throw Error()
    const reader=response.body.getReader(),parts=[]
    let total=0
    for(;;){
      const {done,value}=await reader.read()
      if(done)break
      if((total+=value.length)>max){await reader.cancel();throw Error()}
      parts.push(value)
    }
    self.postMessage(new Blob(parts,{type:response.headers.get('Content-Type')||''}))
  }catch{self.postMessage(null)}
}
