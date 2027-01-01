// Local, sample-only reader. Does not use or expose the Worker's API, cookies, or bindings.
import {gunzipSync} from 'node:zlib'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
const raw=readFileSync(new URL('../worker.js',import.meta.url),'utf8')
const assets=JSON.parse(raw.split('const ASSETS = ')[1].split(';\n\n// worker/auth.js')[0])
assets['/switch.js']=assets['/switch.js'].replace(/refresh\(\)\s*$/,'window.addEventListener("load",()=>{startSample();document.getElementById("edit").click()},{once:true})')
const port=Number(process.env.PORT||4173)
createServer((req,res)=>{
  const path=req.url.split('?')[0],key=path==='/'?'/index.html':path
  if(req.headers.host!=='127.0.0.1:'+port||req.method!=='GET'||!Object.hasOwn(assets,key)){
    res.writeHead(404,{'Content-Type':'application/json'})
    return res.end('{"ok":false,"code":"unavailable"}')
  }
  const kind=key.split('.').at(-1)
  const mime={js:'application/javascript',css:'text/css',html:'text/html',txt:'text/plain',bcmap:'application/octet-stream'}
  res.writeHead(200,{'Content-Type':mime[kind]+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'SAMEORIGIN'})
  const asset=assets[key]
  res.end(asset.gzip?gunzipSync(Buffer.from(asset.gzip,'base64')):asset)
}).listen(port,'127.0.0.1',()=>console.log('Markbay · http://127.0.0.1:'+port+' · sample notes only · Ctrl+C to stop'))
