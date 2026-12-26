// Use the note title at insertion time. Keep the original name through later moves.
const taipeiClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
  hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit'
})
function newImageName(title, type, files, instant=new Date()){
  const t=Object.fromEntries(taipeiClock.formatToParts(instant).map(({type,value})=>[type,value]))
  const stamp=t.year+t.month+t.day+'-'+t.hour+t.minute+t.second
  let prefix='',len=0
  // Reserve room for a timestamp, collision suffix and extension on export.
  for(const ch of title.trim().replace(/\.md$/i,'')){
    len+=new TextEncoder().encode(ch).length
    if(len>220)break
    prefix+=ch
  }
  const base=(prefix||mbText('未命名筆記'))+stamp
  const ext='.'+type.split('/')[1]
  let file=base+ext, seq=0
  while(files.has(file))file=base+'-'+(++seq)+ext
  return file
}
// Keep CJK text legible but escape characters with special meaning in URLs and Markdown.
function linkFile(file){
  return file.replace(/[\s%#()\[\]<>"&`]/gu, ch=>encodeURIComponent(ch).replace('(','%28').replace(')','%29'))
}
function fileLabel(file){
  const split=/^(.+)(\d{8}-\d{6}(?:-\d+)?)(\.\w+)$/.exec(file)
  if(!split)return '<span class="grow">'+esc(file)+'</span>'
  return '<span class="grow attachment-name">'+esc(split[1])+'<small>'+esc(split[2]+split[3])+'</small></span>'
}
