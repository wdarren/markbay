'use strict'
window.MarkbayVideo=(()=>{
  const origin='https://www.youtube-nocookie.com'
  function parse(raw){
    try{
      const url=new URL(raw)
      if(!/^https?:$/.test(url.protocol)||url.username||url.password)return
      const host=url.hostname.replace(/^(?:www\.|m\.|music\.)/,'')
      const seg=url.pathname.split('/')
      const id=host==='youtu.be'?seg[1]:
        ['youtube.com','youtube-nocookie.com'].includes(host)?
          seg[1]==='watch'?url.searchParams.get('v'):['embed','shorts','live'].includes(seg[1])?seg[2]:'':''
      if(!/^[A-Za-z0-9_-]{11}$/.test(id||''))return
      const value=url.searchParams.get('t')??url.searchParams.get('start')??new URLSearchParams(url.hash.slice(1)).get('t')
      const m=/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(value||'')
      const seconds=m?Number(m[1]||0)*3600+Number(m[2]||0)*60+Number(m[3]||0):0
      return {id,seconds:Math.min(seconds,604800),explicit:!!m&&!!value}
    }catch{}
  }
  const format=n=>[...(n>=3600?[Math.floor(n/3600)]:[]),Math.floor(n/60)%60,Math.floor(n%60)].map(i=>String(i).padStart(2,'0')).join(':')
  const address=(id,seconds)=>'https://www.youtube.com/watch?v='+id+'&t='+seconds+'s'
  function collect(md){
    const items=[]
    for(const line of md.replace(/^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^\1[ \t]*$|(?![\s\S]))/gm,'').split('\n')){
      const clean=line.replace(/`[^`]*`/g,'')
      for(const m of clean.matchAll(/https?:\/\/[a-z0-9.-]+\/[^\s<>"\])，。]+/ig)){
        const data=parse(m[0])
        if(data)items.push({...data,label:clean.slice(m.index+m[0].length).replace(/^[\s)>*-]+/,'').slice(0,80)})
      }
    }
    return items
  }
  function create({view,txt,btn,text,insert,editable,progress,quick}){
    let id='',pos=0,duration=0,player,waiting,timeout,ready=false,rate=1,paused=true,stored=-1
    const bar=el('form','urlBar'),input=el('input'),go=btn('',null,'soft')
    input.type='url';input.required=true;go.type='submit'
    bar.append(input,go)
    const browser=el('div','sourceBrowser'),hint=el('p','sourceHint'),links=el('div','refChoices')
    browser.append(hint,links)
    const active=el('div','videoActive'),box=el('div','videoBox'),aside=el('div','videoInfo'),titleRow=el('div','videoTitle'),title=el('strong')
    const swap=btn('',null,'soft changeVid')
    const external=link('↗','', 'soft')
    titleRow.append(title,external,swap)
    const tools=el('div','vidTools'),skip=el('div','skip'),speed=el('select')
    const back=btn('↶ 5s',()=>seek(pos-5)),forward=btn('↷ 5s',()=>seek(pos+5))
    const opt=el('label','pauseOption'),check=el('input'),caption=el('span')
    check.type='checkbox';check.checked=true
    opt.append(check,caption)
    function speeds(rates){
      speed.replaceChildren(...rates.filter(r=>Number.isFinite(r)&&r>0).map(r=>new Option(r+'×',r)))
      speed.value=String(rate)
    }
    speeds([.25,.5,.75,1,1.25,1.5,1.75,2])
    speed.onchange=()=>command('setPlaybackRate',[Number(speed.value)])
    skip.append(back,forward,speed)
    const stamp=btn('',add,'stampBtn'),hot=btn('',add,'stampBtn')
    const compact=el('div','mobileVideo')
    compact.append(btn('↶ 5s',()=>seek(pos-5)),btn('↷ 5s',()=>seek(pos+5)),hot)
    const msg=el('div','srcFeedback'),index=el('div','stampList')
    tools.append(skip,opt,stamp)
    aside.append(titleRow,tools,msg)
    active.append(box,aside)
    active.hidden=index.hidden=true
    view.append(bar,browser,active,index)
    function translate(){
      input.placeholder=txt('貼上 YouTube 影片網址','Paste a YouTube link')
      input.setAttribute('aria-label',input.placeholder);go.textContent=txt('開啟','Open')
      hint.textContent=txt('貼上網址，或開啟筆記裡的影片。點選時間戳記即可跳轉。','Paste a link or choose a video from this note. Select a timestamp to jump.')
      swap.textContent=txt('更換','Change');external.title=txt('在 YouTube 開啟','Open on YouTube')
      caption.textContent=txt('插入時暫停','Pause on insert')
      speed.setAttribute('aria-label',txt('播放速度','Speed'))
      if(id){paint();refresh()}
    }
    function paint(){
      const sec=Math.max(0,Math.floor(pos))
      const label=txt('＋ 插入時間戳記 ','＋ Insert ')+format(sec)
      for(const b of [stamp,hot]){
        if(b.textContent!==label)b.textContent=label
        b.disabled=!editable()||!ready
      }
      external.href=address(id,sec)
      if(ready&&sec!==stored){progress('yt:'+id,sec);stored=sec}
      let active=null
      for(const b of index.querySelectorAll('button')){
        if(+b.dataset.time<=sec)active=b
      }
      for(const b of index.querySelectorAll('button'))b.classList.toggle('current',b===active)
    }
    function refresh(){
      const all=collect(text())
      const vids=new Map(all.map(v=>[v.id,v]))
      links.replaceChildren()
      for(const item of vids.values()){
        if(item.id===id)continue
        const b=btn('',()=>load({...item,explicit:false}),'refChoice')
        b.append(el('i','ytMark'),el('span','','YouTube · '+item.id),el('small','',format(progress('yt:'+item.id))))
        links.append(b)
      }
      browser.hidden=!!id&&bar.hidden
      if(!id)return
      const times=all.filter(x=>x.id===id&&x.explicit).sort((a,b)=>a.seconds-b.seconds)
      index.hidden=!times.length
      const h=el('strong','stampHead',txt('本篇時間戳記','Timestamps'))
      h.append(el('small','',String(times.length)));index.replaceChildren(h)
      for(const item of times){
        const b=btn('',()=>seek(item.seconds),'stampItem')
        b.dataset.time=String(item.seconds)
        b.append(el('span','',format(item.seconds)),el('span','',item.label||txt('跳到此處','Jump here')),icon('right'))
        index.append(b)
      }
      paint()
    }
    function add(){
      if(!id||!ready)return
      const sec=Math.floor(pos)
      if(check.checked)command('pauseVideo')
      insert('['+format(sec)+']('+address(id,sec)+')')
    }
    function send(data){
      player?.contentWindow?.postMessage(JSON.stringify(data),origin)
    }
    function command(func,args=[]){send({event:'command',func,args})}
    function seek(value){
      if(!id)return
      pos=Math.min(Math.max(0,Math.floor(value)),duration||604800)
      command('seekTo',[pos,true]);paint()
    }
    // Keep the player cross-origin. Never give the YouTube scripts access to the vault.
    function onMessage(e){
      if(e.origin!==origin||!player||e.source!==player.contentWindow)return
      let data
      try{data=typeof e.data==='string'?JSON.parse(e.data):e.data}catch{return}
      if(!data)return
      if(data.event==='onError'){error();return}
      if(!['infoDelivery','initialDelivery','onReady','onStateChange'].includes(data.event))return
      const info=data.info||{}
      if(!ready&&(data.event==='onReady'||Number.isFinite(info.currentTime)||info.videoData?.video_id)){
        clearInterval(waiting);clearTimeout(timeout);ready=true;msg.replaceChildren()
        if(pos>0)command('seekTo',[pos,true])
      }
      if(Number.isFinite(info.currentTime)&&info.currentTime>=0&&(info.currentTime||paused===false))pos=info.currentTime
      if(Number.isFinite(info.duration))duration=info.duration
      if(Number.isFinite(info.playbackRate)){rate=info.playbackRate;speed.value=String(rate)}
      if(Array.isArray(info.availablePlaybackRates)&&info.availablePlaybackRates.length)speeds(info.availablePlaybackRates)
      if(info.videoData?.title)title.textContent=String(info.videoData.title).slice(0,200)
      if(info.playerState!=null||data.event==='onStateChange')paused=(info.playerState??data.info)!==1
      paint()
    }
    function clear(){
      clearInterval(waiting);clearTimeout(timeout)
      player?.remove();player=null;ready=false;paused=true;duration=0;stored=-1
    }
    function error(){
      clearInterval(waiting);clearTimeout(timeout);ready=false;paint()
      msg.replaceChildren(el('span','',txt('無法連接播放器，請改在 YouTube 開啟。','Player unavailable. Open on YouTube.')),link('YouTube ↗',address(id,Math.floor(pos))))
    }
    function load(data){
      if(!data)return
      if(data.id===id&&ready){bar.hidden=browser.hidden=true;if(data.explicit)seek(data.seconds);return}
      clear();id=data.id;pos=data.explicit?data.seconds:progress('yt:'+id)
      input.value=address(id,Math.floor(pos))
      active.hidden=false;bar.hidden=true;browser.hidden=true
      title.textContent='YouTube · '+id;msg.textContent=''
      player=el('iframe')
      player.title='YouTube';player.referrerPolicy='strict-origin-when-cross-origin'
      player.allow='autoplay; encrypted-media; picture-in-picture; fullscreen'
      const src=new URL(origin+'/embed/'+id)
      src.search=new URLSearchParams({enablejsapi:1,playsinline:1,origin:location.origin,start:Math.floor(pos),rel:0})
      player.src=src.href
      box.replaceChildren(player)
      const listen=()=>{send({event:'listening',id:1,channel:'widget'});command('addEventListener',['onError']);command('addEventListener',['onStateChange'])}
      player.onload=listen;waiting=setInterval(listen,450);timeout=setTimeout(error,13000)
      refresh();quick()
    }
    bar.onsubmit=e=>{
      e.preventDefault()
      const data=parse(input.value.trim())
      if(!data)return toast(txt('請輸入有效的 YouTube 影片網址。','Enter a valid YouTube video URL.'))
      load(data)
    }
    swap.onclick=()=>{bar.hidden=!bar.hidden;browser.hidden=bar.hidden;if(!bar.hidden){input.focus();input.select()}}
    window.addEventListener('message',onMessage)
    translate()
    return {load,refresh,translate,quick:()=>id?compact:null,hide(){command('pauseVideo')},destroy(){clear();window.removeEventListener('message',onMessage)}}
  }
  return Object.assign(create,{parse,format,collect})
})()
