'use strict'
// One on-demand instance per engine, shared by the reader and both editors.
// Keep temporary SVG, CSS, ids and parser state out of the editable document.
// The renderer gets no network access for images, fonts or data requests.
const Engines=(()=>{
  const loads=new Map()
  let serial=0
  function load(name){
    if(loads.has(name))return loads.get(name).ready
    const frame=el('iframe','engineFrame')
    frame.setAttribute('aria-hidden','true');frame.tabIndex=-1
    frame.title=name
    const ready=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Renderer timeout')),20000)
      frame.onload=async()=>{
        try{
          const w=frame.contentWindow,doc=w.document
          if(name==='mathjax')w.MathJax={
            startup:{typeset:false},tex:{packages:['base','ams'],maxBuffer:16000},
            options:{enableMenu:false,enableAssistiveMml:false},svg:{fontCache:'none'}
          }
          const script=doc.createElement('script')
          await new Promise((done,fail)=>{
            script.src=window.mbScripts?.[name]||'/vendor/'+name+'.js'
            script.onload=done;script.onerror=fail
            doc.head.append(script)
          })
          if(name==='mathjax'){
            await w.MathJax.startup.promise
            resolve(w.MathJax)
          }else{
            w.mermaid.initialize({startOnLoad:false,securityLevel:'strict',suppressErrorRendering:true,
              htmlLabels:false,flowchart:{htmlLabels:false},maxTextSize:50000,maxEdges:500})
            resolve(w.mermaid)
          }
        }catch(err){reject(err)}
        finally{clearTimeout(timer)}
      }
      frame.srcdoc='<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\' blob:'+(window.mbScripts?' data:':'')+'; style-src \'unsafe-inline\'"><body></body>'
      document.body.append(frame)
    })
    loads.set(name,{frame,ready})
    ready.catch(()=>{frame.remove();if(loads.get(name)?.frame===frame)loads.delete(name)})
    return ready
  }
  async function draw(kind,source){
    if(!source.trim())throw Error('Empty source')
    if(kind==='mermaid'){
      // Do not let note-level configuration override the site's restrictions.
      if(/%%\s*\{|^\s*---|^\s*click\s/im.test(source)||source.length>50000)throw Error('Unsupported directive')
      const engine=await load('mermaid')
      const {svg}=await engine.render('mbDiagram'+(++serial),source)
      const root=new DOMParser().parseFromString(svg,'image/svg+xml').documentElement
      if(root.localName!=='svg')throw Error('Invalid diagram')
      const [, ,width,height]=root.getAttribute('viewBox')?.split(/\s+/).map(Number)||[]
      if(width>0&&height>0){
        root.setAttribute('width',Math.ceil(width))
        root.setAttribute('height',Math.ceil(height))
      }
      return {svg:new XMLSerializer().serializeToString(root)}
    }
    const engine=await load('mathjax')
    const result=await engine.tex2svgPromise(source,{display:kind==='display'})
    const svg=result.querySelector('svg')
    if(!svg||result.querySelector('[data-mjx-error],[data-mml-node="merror"]'))throw Error('Invalid TeX')
    return {svg:new XMLSerializer().serializeToString(svg),align:svg.style.verticalAlign,
      width:svg.getAttribute('width'),height:svg.getAttribute('height')}
  }
  function reset(){
    for(const {frame} of loads.values())frame.remove()
    loads.clear()
  }
  return {draw,reset}
})()
