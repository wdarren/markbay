// Per-request selection. Bind the immutable Git snapshot to the current visitor,
// the selected repo, branch, mode and visibility. No remote tokens in the client.
const repoOK=r=>typeof r==='string'&&/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/.test(r)&&!['.','..'].includes(r.split('/')[1])
const branchOK=b=>typeof b==='string'&&b.length>0&&b.length<600&&!/^[-/]|[/.]$|\.\.|\/\/|@\{|[\x00-\x20\x7f~^:?*\[\\]/.test(b)&&b!=='@'&&b.split('/').every(x=>!x.startsWith('.')&&!x.endsWith('.lock'))
const keysOf=o=>Object.keys(o).sort().join(',')
const refPath=b=>b.split('/').map(encodeURIComponent).join('/')
const bytesFor=s=>new TextEncoder().encode(s)
async function grantKey(env){
  if(typeof env.SESSION_SECRET!=='string'||env.SESSION_SECRET.length<32)throw Error('No signing secret')
  return crypto.subtle.importKey('raw',bytesFor(env.SESSION_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
}
async function signScope(env,user,scope){
  const body=JSON.stringify({...scope,expires:Date.now()+8*3600*1000})
  const signature=await crypto.subtle.sign('HMAC',await grantKey(env),bytesFor(JSON.stringify([user,body])))
  return {body,signature:btoa(String.fromCharCode(...new Uint8Array(signature)))}
}
async function checkScope(env,user,ticket){
  try{
    if(typeof ticket?.body!=='string'||ticket.body.length>4000||typeof ticket.signature!=='string'||ticket.signature.length!==44)return null
    const valid=await crypto.subtle.verify('HMAC',await grantKey(env),Uint8Array.from(atob(ticket.signature),ch=>ch.charCodeAt(0)),bytesFor(JSON.stringify([user,ticket.body])))
    if(!valid)return null
    const s=JSON.parse(ticket.body)
    if(s.expires>Date.now()&&repoOK(s.repo)&&branchOK(s.branch)&&hex(s.sha))return s
  }catch{}
  return null
}
