'use strict'
// Reuse the reader's block parser. Never round-trip a note through HTML.
const MarkdownFormat=(()=>{
  const undo=new WeakMap()
  function simpleList(raw){
    // Leave loose lists, continuations, quotes and code inside lists untouched.
    const lines=raw.split('\n'),levels=[],out=[]
    for(const line of lines){
      const m=/^( *)([-+*]|\d{1,9}[.)]) {1,4}(\S.*)$/.exec(line)
      if(!m)return raw
      const indent=m[1].length
      while(levels.length&&levels.at(-1).indent>=indent)levels.pop()
      const pad=levels.at(-1)?.child||0
      levels.push({indent,child:pad+m[2].length+1})
      out.push(' '.repeat(pad)+m[2]+' '+m[3])
    }
    const next=out.join('\n')
    return next!==raw&&marked.parse(next)===marked.parse(raw)?next:raw
  }
  function format(text){
    const prefix=text.match(/^\uFEFF?(?:---[ \t]*\r?\n[\s\S]*?^(?:---|\.\.\.)[ \t]*(?:\r?\n|$))?/m)[0]
    if(/^\uFEFF?---[ \t]*\r?\n/.test(text)&&prefix.length<4)return text
    const original=text.slice(prefix.length),eol=original.includes('\r\n')?'\r\n':'\n'
    const body=original.replace(/\r\n/g,'\n')
    if(!body.trim()||body.includes('\r')||eol==='\r\n'&&/(^|[^\r])\n/.test(original))return text
    const tokens=marked.lexer(body)
    // Tokenizers can consume a reference definition without emitting its raw text.
    if(tokens.map(t=>t.raw).join('')!==body)return text
    const blocks=[]
    for(const token of tokens){
      if(token.type==='space')continue
      let raw=token.raw.replace(/\n+$/,'')
      if(token.type==='heading')raw=raw.replace(/^( {0,3}#{1,6})[ \t]+(?=\S)/,'$1 ')
      if(token.type==='list')raw=simpleList(raw)
      blocks.push(raw)
    }
    const next=blocks.join('\n\n')+(body.endsWith('\n')?'\n':'')
    if(body===next)return text
    // Preserve rendered structure and physical hard breaks, including wiki links.
    if(marked.parse(body,{breaks:true})!==marked.parse(next,{breaks:true}))return text
    return prefix+next.replace(/\n/g,eol)
  }
  function allowed(f){
    return f?.kind==='note'&&f.text!==undefined&&canEdit()&&!working&&!blocking&&!updating&&!pendingHead&&db.exact.get(f.path)===f
  }
  function preview(f){
    if(!allowed(f)||active!==f.path)return
    const box=modal(mbText('整理 Markdown 格式')),before=f.text
    box.append(el('strong','',f.path))
    let after
    try{
      after=format(before)
      if(after!==before&&format(after)!==after)throw Error()
    }catch{return block(mbText('無法安全整理，請檢查 Markdown 結構。'))}
    if(before===after){box.append(hint(mbText('沒有需要整理的格式。')));return}
    renderDifference(box,{kind:'note',original:before,text:after})
    addActions(box,action(mbText('取消'),()=>$('panel').close()),action(mbText('套用至草稿'),()=>{
      if(!allowed(f)||active!==f.path||f.text!==before)return block(mbText('原文已變動，請重新檢查。'))
      undo.set(f,{before,after})
      work.update(f,after)
      sync();$('panel').close();reopen()
      toast(mbText('格式已整理，可在「變更」復原。'))
    },'primary'))
  }
  function controls(box,f,review=false){
    if(review&&!undo.has(f)||!allowed(f))return
    if(!review)box.append(button(mbText('整理 Markdown 格式'),()=>preview(f),'note','option'))
    const last=undo.get(f)
    if(!last||last.after!==f.text)return
    box.append(action(mbText('復原 Markdown 格式整理')+(review?' · '+f.path:''),()=>{
      if(!allowed(f)||last.after!==f.text)return block(mbText('原文已變動，請重新檢查。'))
      undo.delete(f)
      work.update(f,last.before)
      sync();$('panel').close();reopen()
    }))
  }
  return {format,controls}
})()
