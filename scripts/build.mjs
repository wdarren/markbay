import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Script } from 'node:vm'
const assets=Object.create(null)
const add=async (path,file)=>{
  const source=await readFile(file,'utf8')
  if(file.endsWith('.js'))new Script(source,{filename:file})
  assets[path]=source
}
for(const key of ['index.html','i18n.js','reader.css','reader.js','links.js','model.js','knowledge.js','index-session.js','knowledge-ui.js','search.js','knowledge.css','studio.js','studio.css','switch.css','switch.js'])await add('/'+key,'reader/'+key)
for(const key of ['marked.js','js-yaml.js','marked-LICENSE.txt'])await add('/vendor/'+key,'legacy/vendor/'+key)
for(const key of ['index.html','editor.css','app.js','layout.js','markdown.js','properties.js','frame.js','shortcuts.js'])await add('/edit/'+key,'editor/'+key)
for(const key of ['images.js','sections.js','tables.js','folio.css','sections.css','responsive.css'])await add('/edit/'+key,'legacy/'+key)
const logo='data:image/webp;base64,'+(await readFile('reader/mark.webp')).toString('base64')
assets['/index.html']=assets['/index.html'].replaceAll('FOLIO_MARK',logo)
const modules=['auth','github','selection','submit','index']
const api=(await Promise.all(modules.map(async n=>'\n// worker/'+n+'.js\n'+await readFile('worker/'+n+'.js','utf8')))).join('\n')
const bundle='// Markbay 1.3.0 · Cloudflare Worker ES module\nconst BRAND='+JSON.stringify(logo)+'\nconst ASSETS = '+JSON.stringify(assets)+';\n'+api
if(/oai-authenticated|signin-with-chatgpt|signout-with-chatgpt|ctx\??\.props|appgprj_|connector_[0-9a-f]{12}|pickRead|pickWrite|reviewWriteMode/i.test(bundle))throw Error('Unexpected v11 code or owner-specific data')
await mkdir('dist',{recursive:true})
await writeFile('dist/markbay.js',bundle)
if(typeof (await import(pathToFileURL(resolve('dist/markbay.js')))).default?.fetch!=='function')throw Error('Missing fetch')
const license=await readFile('LICENSE','utf8')
await writeFile('dist/worker.js','/*\n'+license+'*/\n'+bundle)
console.log('Markbay v1.3.0 · dist/markbay.js · '+Buffer.byteLength(bundle)+' bytes')
