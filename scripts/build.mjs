import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Script } from 'node:vm'
import { gzipSync } from 'node:zlib'
const assets=Object.create(null)
const add=async (path,file)=>{
  const source=await readFile(file,'utf8')
  if(file.endsWith('.js'))new Script(source,{filename:file})
  assets[path]=source
}
for(const key of ['index.html','notation.js','notation.css','engines.js','footnotes.js','link-preview.js','i18n.js','reader.css','reader.js','links.js','model.js','knowledge.js','index-session.js','knowledge-ui.js','search.js','knowledge.css','attachments.js','submission.js','studio.js','studio.css','format.js','workspace.js','workspace.css','library.js','switch.css','switch.js','sources.js','video.js','pdf.js','pptx.js','pptx-canvas.js','pptx-notes.js','powerpoint.js','powerpoint.css','sources.css','download.js'])await add('/'+key,'reader/'+key)
for(const key of ['marked.js','js-yaml.js','marked-LICENSE.txt'])await add('/vendor/'+key,'legacy/vendor/'+key)
for(const key of ['index.html','editor.css','notation-tools.js','app.js','layout.js','markdown.js','properties.js','caret.js','actions.js','frame.js','shortcuts.js','capture.js'])await add('/edit/'+key,'editor/'+key)
for(const key of ['images.js','sections.js','tables.js','folio.css','sections.css','responsive.css'])await add('/edit/'+key,'legacy/'+key)
// Keep the single-file Worker small. Only the requested library or PDF
// character map is inflated, and the two renderers load independently.
async function pack(path,file){
  assets[path]={gzip:gzipSync(await readFile(file),{level:9}).toString('base64')}
}
await pack('/vendor/mermaid.js','node_modules/@mermaid-js/tiny/dist/mermaid.tiny.js')
assets['/vendor/mermaid-LICENSE.txt']=await readFile('node_modules/@mermaid-js/tiny/LICENSE','utf8')
await pack('/vendor/mathjax.js','node_modules/mathjax/es5/tex-svg.js')
assets['/vendor/mathjax-LICENSE.txt']=await readFile('node_modules/mathjax/LICENSE','utf8')
// Serve PDF.js only to authenticated clients. The browser requests it on demand.
for(const file of ['pdf','pdf.worker']){
  await pack('/vendor/'+file+'.js','node_modules/pdfjs-dist/legacy/build/'+file+'.min.mjs')
}
assets['/vendor/pdf-LICENSE.txt']=await readFile('node_modules/pdfjs-dist/LICENSE','utf8')
const cmapDir='node_modules/pdfjs-dist/cmaps/'
assets['/vendor/cmaps/LICENSE.txt']=await readFile(cmapDir+'LICENSE','utf8')
for(const file of (await readdir(cmapDir)).sort()){
  if(file.endsWith('.bcmap'))await pack('/vendor/cmaps/'+file,cmapDir+file)
}
const logo='data:image/webp;base64,'+(await readFile('reader/mark.webp')).toString('base64')
assets['/index.html']=assets['/index.html'].replaceAll('FOLIO_MARK',logo)
const modules=['auth','github','selection','history','submit','index']
const api=(await Promise.all(modules.map(async n=>'\n// worker/'+n+'.js\n'+await readFile('worker/'+n+'.js','utf8')))).join('\n')
const bundle='// Markbay 1.9.0 · Cloudflare Worker ES module\nconst BRAND='+JSON.stringify(logo)+'\nconst ASSETS = '+JSON.stringify(assets)+';\n'+api
if(/oai-authenticated|signin-with-chatgpt|signout-with-chatgpt|ctx\??\.props|appgprj_|connector_[0-9a-f]{12}|pickRead|pickWrite|reviewWriteMode/i.test(bundle))throw Error('Unexpected v11 code or owner-specific data')
await mkdir('dist',{recursive:true})
await writeFile('dist/markbay.js',bundle)
if(typeof (await import(pathToFileURL(resolve('dist/markbay.js')))).default?.fetch!=='function')throw Error('Missing fetch')
const license=await readFile('LICENSE','utf8')
await writeFile('dist/worker.js','/*\n'+license+'*/\n'+bundle)
console.log('Markbay v1.9.0 · dist/markbay.js · '+Buffer.byteLength(bundle)+' bytes')
