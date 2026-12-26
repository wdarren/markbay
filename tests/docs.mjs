// Check links in our guides without fetching external sites or treating examples as real notes.
import {readFileSync, statSync} from 'node:fs'
import {dirname, resolve} from 'node:path'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
const read=p=>readFileSync(p,'utf8')
const {version}=JSON.parse(read('package.json'))
const files=['START-HERE.html','CHANGELOG.md']
for(const base of ['README','docs/DEPLOY','docs/USER-GUIDE']){
  const pair=[base+'.md',base+'.zh-TW.md']
  files.push(...pair)
  for(const file of pair){
    const other=pair.find(f=>f!==file)
    assert.ok(read(file).includes(other.split('/').pop()),file+' is missing a language link')
  }
}
const clean=body=>body.replace(/```[\s\S]*?```/g,'').replace(/`[^`\n]*`/g,'')
const anchors=body=>[...body.matchAll(/^#+ (.+)$/gm)].map(m=>
  m[1].toLowerCase().replace(/[^\p{L}\p{N} _-]/gu,'').replaceAll(' ','-'))
for(const file of files){
  const src=read(file)
  assert.ok(src.includes(version),file+' version')
  for(const [,url] of clean(src).matchAll(/(?:\]\(|(?:href|src)=")([^")\s]+)/g)){
    if(/^(https:|data:)/.test(url))continue
    const [path,id]=url.split('#')
    const target=path?resolve(dirname(file),path):resolve(file)
    assert.ok(statSync(target).isFile(),file+' → '+url)
    if(!id)continue
    const body=read(target)
    assert.ok(anchors(body).includes(id)||body.includes('id="'+id+'"'),file+' → '+url)
  }
}
const setup=new JSDOM(read('START-HERE.html')).window.document
for(const lang of ['en','zh-TW']){
  const section=setup.getElementById(lang)
  assert.equal(section.lang,lang)
  for(const name of ['APP_ORIGIN','GITHUB_OWNER_ID','GITHUB_CLIENT_ID','GITHUB_CLIENT_SECRET','SESSION_SECRET']){
    assert.ok(section.textContent.includes(name),lang+' needs '+name)
  }
  assert.ok(section.textContent.includes('/auth/callback'))
  const png=readFileSync('docs/images/editor-'+lang+'.png')
  assert.equal(png.subarray(1,4).toString(),'PNG')
}
console.log('PASS · bilingual guides, navigation, screenshots and setup instructions')
