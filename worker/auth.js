// Single-owner GitHub App. Only this Worker can open the two host-bound cookies.
const loginKey='__Host-markbay', flowKey='__Host-markbay-flow'
const callbackPath='/auth/callback'
const enc=new TextEncoder()
const base64url=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
const unbase=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),x=>x.charCodeAt(0))
const nonce=()=>base64url(crypto.getRandomValues(new Uint8Array(32)))
const cookie=(key,value,ttl)=>key+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+ttl
function configured(env){
  try{
    const u=new URL(env.APP_ORIGIN)
    return u.protocol==='https:'&&u.origin===env.APP_ORIGIN&&/^\d+$/.test(env.GITHUB_OWNER_ID||'')&&
      !!env.GITHUB_CLIENT_ID&&!!env.GITHUB_CLIENT_SECRET&&env.SESSION_SECRET?.length>=32
  }catch{return false}
}
async function cookieKey(env,name){
  const key=await crypto.subtle.importKey('raw',enc.encode(env.SESSION_SECRET),'HKDF',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode(env.APP_ORIGIN),
    info:enc.encode(JSON.stringify([name,env.GITHUB_CLIENT_ID,env.GITHUB_OWNER_ID]))},
    key,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function seal(env,name,data,ttl){
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const payload=enc.encode(JSON.stringify({...data,until:Date.now()+ttl*1000}))
  const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv},await cookieKey(env,name),payload)
  const value=base64url(iv)+'.'+base64url(bytes)
  if(value.length>3800)throw Error('Oversized session')
  return cookie(name,value,ttl)
}
async function readCookie(req,env,name){
  try{
    const raw=(req.headers.get('cookie')||'').split(';').map(s=>s.trim()).find(x=>x.startsWith(name+'='))
    if(!raw||raw.length>4096)return null
    const pieces=raw.slice(name.length+1).split('.')
    if(pieces.length!==2)return null
    const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:unbase(pieces[0])},await cookieKey(env,name),unbase(pieces[1]))
    const data=JSON.parse(new TextDecoder().decode(bytes))
    return data.until>Date.now()?data:null
  }catch{return null}
}
function redirect(location,...cookies){
  const headers=new Headers({...baseHeaders,Location:location})
  for(const c of cookies)headers.append('Set-Cookie',c)
  return new Response(null,{status:303,headers})
}
function gate(req,reason='',status=200){
  const setup=status===503
  const requested=new URL(req.url).searchParams.get('lang')
  const override=['en','zh-TW'].includes(requested)?requested:null
  const saved=req.headers.get('cookie')?.match(/(?:^|;\s*)__Host-markbay-language=(en|zh-TW)(?:;|$)/)?.[1]
  const lang=override||saved||(/^zh\b/i.test(req.headers.get('accept-language')||'')?'zh-TW':'en')
  const en=lang==='en'
  const title=setup?(en?'Finish setting up Markbay':'完成部署設定'):(en?'Open your vault':'開啟私人知識庫')
  const message=setup
    ?(en?'Set the origin, owner ID, GitHub App credentials and session secret in Cloudflare, then reload.':'請在 Cloudflare 設定站台網址、站主 ID、GitHub App 與工作階段密鑰，再重新載入。')
    :reason==='denied'?(en?'Only the owner can sign in. Switch GitHub accounts.':'這個帳號不是站主，請切換 GitHub 帳號。')
    :reason==='retry'?(en?'Authorization expired or was canceled. Sign in again.':'本次授權未完成或已逾時，請重新登入。')
    :(en?'Sign in with GitHub to continue editing your Markdown notes.':'登入 GitHub，繼續編輯你的 Markdown 筆記。')
  const headers={...baseHeaders,'Content-Language':lang,'Content-Type':'text/html; charset=utf-8'}
  if(override)headers['Set-Cookie']='__Host-markbay-language='+override+'; Path=/; Secure; SameSite=Lax; Max-Age=31536000'
  const toggle='/?lang='+(en?'zh-TW':'en')+(reason==='denied'||reason==='retry'?'&amp;auth='+reason:'')
  const page=`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Markbay · ${title}</title><link rel="icon" href="${BRAND}">
<style>*{box-sizing:border-box}body{margin:0;background:#f6f6f5;color:#232426;font:15px/1.7 system-ui,"PingFang TC","Microsoft JhengHei",sans-serif;min-height:100dvh;display:grid;place-items:center;padding:20px}main{background:white;border:1px solid #e5e5e4;border-radius:20px;width:min(398px,100%);padding:36px;box-shadow:0 8px 40px #1111}header{display:flex;align-items:center;gap:10px;font-size:26px;letter-spacing:-1px;font-weight:650}img{width:40px}small{font-size:12px;letter-spacing:.3px;color:#686868;margin-left:auto}h1{font-size:22px;line-height:1.5;margin:32px 0 8px}p{color:#646568;margin:0 0 24px}a{display:block;border-radius:9px;background:#242425;color:white;text-align:center;padding:11px;text-decoration:none;font-weight:600}a:hover{background:#414142}footer{font-size:12px;color:#767676;text-align:center;margin-top:17px}a.lang{background:transparent;color:#555;font-size:13px;margin:15px auto -16px;text-decoration:underline;width:fit-content}</style></head>
<body><main><header><img alt="" src="${BRAND}">Markbay <small>v1.9.0</small></header>
<h1>${title}</h1>
<p>${message}</p>
${setup?'':'<a href="/auth/login">'+(en?'Sign in with GitHub':'使用 GitHub 登入')+'</a><footer>'+(en?'Owner only · Drafts stay in this tab':'只允許站主登入 · 草稿僅保留在本分頁')+'</footer>'}
<a class="lang" href="${toggle}" lang="${en?'zh-TW':'en'}">${en?'繁體中文':'English'}</a>
</main></body></html>`
  return new Response(page,{status,headers:{...headers,
    'Content-Security-Policy':"default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}})
}
async function beginLogin(env){
  const state=nonce(),verifier=nonce()
  const challenge=base64url(await crypto.subtle.digest('SHA-256',enc.encode(verifier)))
  const params=new URLSearchParams({client_id:env.GITHUB_CLIENT_ID,redirect_uri:env.APP_ORIGIN+callbackPath,
    state,code_challenge:challenge,code_challenge_method:'S256',allow_signup:'false'})
  return redirect('https://github.com/login/oauth/authorize?'+params,await seal(env,flowKey,{state,verifier},600))
}
async function finishLogin(req,env,url){
  const q=url.searchParams,flow=await readCookie(req,env,flowKey)
  const drop=cookie(flowKey,'',0)
  if(!flow||q.get('state')!==flow.state||!q.get('code')||q.get('code').length>512)return redirect('/?auth=retry',drop)
  try{
    const payload=new URLSearchParams({client_id:env.GITHUB_CLIENT_ID,client_secret:env.GITHUB_CLIENT_SECRET,
      redirect_uri:env.APP_ORIGIN+callbackPath,code:q.get('code'),code_verifier:flow.verifier})
    const res=await fetch('https://github.com/login/oauth/access_token',{method:'POST',redirect:'manual',headers:{
      'User-Agent':'Markbay/1.9.0','Content-Type':'application/x-www-form-urlencoded','Accept':'application/json'},body:payload})
    if(!res.ok)return redirect('/?auth=retry',drop)
    const auth=await res.json()
    if(typeof auth.access_token!=='string'||!auth.access_token)return redirect('/?auth=retry',drop)
    const user=await github(auth.access_token,'user')
    if(String(user.id)!==env.GITHUB_OWNER_ID)return redirect('/?auth=denied',drop)
    const ttl=Math.min(8*3600,Math.floor(Number(auth.expires_in??28800))-60)
    if(!Number.isFinite(ttl)||ttl<1)return redirect('/?auth=retry',drop)
    const session=await seal(env,loginKey,{id:String(user.id),sid:nonce(),token:auth.access_token},ttl)
    return redirect('/',drop,session)
  }catch{return redirect('/?auth=retry',drop)}
}
