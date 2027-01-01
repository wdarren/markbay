// Build a single local file from the same editor. External playback needs an HTTP(S) origin.
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
const raw=readFileSync('dist/worker.js','utf8')
const a=JSON.parse(raw.split('const ASSETS = ')[1].split(';\n\n// worker/auth.js')[0])
for(const [key,asset] of Object.entries(a)){
  if(asset.gzip&&key.endsWith('.js'))a[key]=gunzipSync(Buffer.from(asset.gzip,'base64')).toString('utf8')
}
const js=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64')
function page(dir){
  const find=url=>a[(url.startsWith('/')?url:dir+url).split('?')[0]]
  return a[dir+'index.html'].replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,url)=>'<style>'+find(url)+'</style>')
    .replace(/<script src="([^"]+)"([^>]*)><\/script>/g,(_,url,attrs)=>'<script src="'+js(find(url))+'"'+attrs+'></script>')
}
a['/switch.js']=a['/switch.js'].replace(/refresh\(\)\s*$/,'window.addEventListener("load",()=>{startSample();document.getElementById("edit").click()},{once:true})')
a['/reader.js']=a['/reader.js'].replace('async function api(op,query,signal){',"async function api(op,query,signal){throw problem('unavailable');")
a['/studio.js']=a['/studio.js'].replace("frame.src='/edit/index.html'",'frame.srcdoc='+JSON.stringify(page('/edit/')))
a['/sources.js']=a['/sources.js'].replace("new Worker('/download.js')","new Worker(window.downloadScript)")
a['/pdf.js']=a['/pdf.js'].replace("import('/vendor/pdf.js')","import(window.pdfScript)").replace("workerSrc='/vendor/pdf.worker.js'","workerSrc=window.pdfThread").replace("cMapUrl:new URL('/vendor/cmaps/',location.href).href,cMapPacked:true,","")
a['/video.js']=a['/video.js'].replace("hint.textContent=txt(","hint.textContent=location.protocol==='file:'?txt('本機單檔可能無法播放 YouTube。可改用專案中的本機預覽伺服器。','YouTube may require a web origin. Use the local preview server for playback.'):txt(")
const scripts=[['downloadScript','/download.js'],['pdfScript','/vendor/pdf.js'],['pdfThread','/vendor/pdf.worker.js']]
const init='window.mbScripts='+JSON.stringify({mathjax:js(a['/vendor/mathjax.js']),mermaid:js(a['/vendor/mermaid.js'])})+';\n'+scripts.map(([id,key])=>'window.'+id+'=URL.createObjectURL(new Blob(['+JSON.stringify(a[key])+'],{type:"text/javascript"}));').join('\n')
const out=page('/').replace('</head>','<script src="'+js(init)+'"></script></head>')
writeFileSync('dist/Markbay-v1.9.0-Preview.html','<!--\n'+readFileSync('LICENSE','utf8')+'\n'+a['/vendor/pdf-LICENSE.txt']+'\n'+a['/vendor/mermaid-LICENSE.txt']+'\n'+a['/vendor/mathjax-LICENSE.txt']+'\n-->\n'+out)
