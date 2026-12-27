'use strict'
// A read-only, in-memory subset of OPC / PresentationML. No DOM nodes from a
// presentation are inserted into the page. Only internal relationships resolve.
const Pptx=(()=>{
  const fail=(why='format')=>{throw Error(why)}
  const decoder=new TextDecoder('utf-8',{fatal:true})
  const crcTable=Uint32Array.from({length:256},(_,n)=>{
    for(let bit=0;bit<8;bit++)n=(n>>>1)^((n&1)?0xedb88320:0)
    return n
  })
  function archive(buffer){
    const bytes=new Uint8Array(buffer),view=new DataView(buffer)
    const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true)
    let end=bytes.length-22
    while(end>=Math.max(0,bytes.length-65557)&&(u32(end)!==0x06054b50||end+22+u16(end+20)!==bytes.length))end--
    if(end<Math.max(0,bytes.length-65557)||u32(end+4)||u16(end+8)!==u16(end+10))fail()
    const count=u16(end+10),start=u32(end+16),parts=new Map()
    if(count>8000||start+u32(end+12)!==end)fail('size')
    let offset=start,total=0
    for(let i=0;i<count;i++){
      if(u32(offset)!==0x02014b50||u16(offset+8)&1)fail()
      const method=u16(offset+10),crc=u32(offset+16),packed=u32(offset+20),size=u32(offset+24)
      const nameLength=u16(offset+28),at=u32(offset+42)
      const name=decoder.decode(bytes.subarray(offset+46,offset+46+nameLength))
      if(!name||parts.has(name)||/\\|^\/|(?:^|\/)\.\.?\/|\0/.test(name))fail()
      if((total+=size)>180000000||size>50000000)fail('size')
      if(u32(at)!==0x04034b50||u16(at+8)!==method||u16(at+6)&1)fail()
      const from=at+30+u16(at+26)+u16(at+28)
      if(from+packed>start||method===0&&packed!==size)fail()
      parts.set(name,{from,packed,size,method,crc})
      offset+=46+nameLength+u16(offset+30)+u16(offset+32)
    }
    if(offset!==end)fail()
    return async(name,limit)=>{
      const entry=parts.get(name)
      if(!entry)return null
      const {from,packed,size,method,crc}=entry
      if(size>limit)fail('size')
      let result=bytes.subarray(from,from+packed)
      if(method===8){
        let inflater
        try{inflater=new DecompressionStream('deflate-raw')}catch{fail('browser')}
        const reader=new Blob([result]).stream().pipeThrough(inflater).getReader()
        result=new Uint8Array(size)
        let pos=0
        for(;;){
          const {value,done}=await reader.read()
          if(done)break
          if(pos+value.length>size){await reader.cancel();fail('size')}
          result.set(value,pos);pos+=value.length
        }
        if(pos!==size)fail()
      }else if(method!==0)fail()
      let sum=-1
      for(let i=0;i<size;i++)sum=crcTable[(sum^result[i])&255]^(sum>>>8)
      if((~sum>>>0)!==crc)fail()
      return result
    }
  }
  const children=(node,name)=>Array.from(node?.children||[]).filter(x=>!name||x.localName===name)
  const one=(node,name)=>children(node,name)[0]
  const first=(node,name)=>node?.getElementsByTagNameNS('*',name)[0]
  const attr=(node,key)=>node?.getAttribute(key)
  const relId=(node,key='id')=>Array.from(node?.attributes||[]).find(a=>a.localName===key&&a.namespaceURI)?.value
  const yes=v=>v==='true'||v==='1'
  const no=v=>v==='false'||v==='0'
  const val=n=>attr(n,'val')
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,Number(v)||0))
  const unit=(node,name)=>clamp(attr(node,name),-1e9,1e9)/12700 // points
  function target(part,raw){
    if(!raw||/[\\:?#\0]/.test(raw)||raw.startsWith('//'))return
    const names=raw.startsWith('/')?[]:part.split('/').slice(0,-1)
    for(const name of raw.split('/')){
      if(name==='..'){if(!names.pop())return}
      else if(name&&name!=='.')names.push(name)
    }
    return names.join('/')
  }
  function imageType(data){
    if(!data||data.length<12)return
    const sig=btoa(String.fromCharCode(...data.subarray(0,12)))
    if(sig.startsWith('iVBORw0KGgo'))return 'image/png'
    if(sig.startsWith('/9j/'))return 'image/jpeg'
    if(sig.startsWith('R0lGOD'))return 'image/gif'
    if(sig.startsWith('UklGR')&&String.fromCharCode(...data.subarray(8,12))==='WEBP')return 'image/webp'
  }
  function documentParts(read,signal){
    const cache=new Map(),media=new Map()
    let xmlBytes=0,nodes=0
    async function xml(path){
      signal?.throwIfAborted()
      const data=await read(path,8000000)
      if(!data)return
      if((xmlBytes+=data.length)>35000000)fail('size')
      const source=decoder.decode(data)
      if(/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(source))fail()
      const doc=new DOMParser().parseFromString(source,'application/xml')
      if(doc.doctype||first(doc,'parsererror'))fail()
      if((nodes+=doc.getElementsByTagName('*').length)>500000)fail('size')
      return doc.documentElement
    }
    async function part(path){
      if(!path)return
      if(cache.has(path))return cache.get(path)
      const root=await xml(path)
      if(!root)fail()
      const rels=new Map(),relPath=path.replace(/[^/]+$/,'_rels/$&.rels')
      for(const r of children(await xml(relPath),'Relationship')){
        const dest=target(path,attr(r,'Target'))
        if(dest&&attr(r,'TargetMode')!=='External')rels.set(attr(r,'Id'),{path:dest,type:attr(r,'Type')?.split('/').pop()})
      }
      const byType=type=>[...rels.values()].find(r=>r.type===type)?.path
      const find=(id,type)=>rels.get(id)?.type===type?rels.get(id).path:undefined
      async function image(blip){
        const name=find(relId(blip,'embed'),'image')
        if(!name)return
        if(!media.has(name)){
          const data=await read(name,50000000),type=imageType(data)
          media.set(name,type?new Blob([data],{type}):null)
        }
        return media.get(name)
      }
      const result={root,byType,find,image}
      cache.set(path,result)
      return result
    }
    return part
  }
  function colors(theme){
    const map={dk1:'000000',lt1:'ffffff',dk2:'203040',lt2:'eeeeee',accent1:'4472c4',accent2:'ed7d31',accent3:'a5a5a5',accent4:'ffc000',accent5:'5b9bd5',accent6:'70ad47'}
    for(const n of children(first(theme,'clrScheme'))){
      const c=n.firstElementChild
      map[n.localName]=attr(c,'lastClr')||val(c)
    }
    Object.assign(map,{tx1:map.dk1,tx2:map.dk2,bg1:map.lt1,bg2:map.lt2})
    return node=>{
      const c=node?.firstElementChild
      if(!c)return
      const hex=c.localName==='schemeClr'?map[val(c)]:attr(c,'lastClr')||val(c)
      if(!/^[a-f\d]{6}$/i.test(hex))return
      const alpha=val(one(c,'alpha'))
      return '#'+hex+(alpha==null?'':Math.round(clamp(alpha,0,100000)*.00255).toString(16).padStart(2,'0'))
    }
  }
  function paragraphs(body,defaults,color,title=false){
    const result=[]
    for(const p of children(body,'p')){
      const prop=one(p,'pPr'),lvl=clamp(attr(prop,'lvl'),0,8)
      const levels=[prop,...[one(body,'lstStyle'),...defaults].map(style=>one(style,'lvl'+(lvl+1)+'pPr'))].filter(Boolean)
      const bullet=levels.flatMap(l=>children(l)).find(n=>['buNone','buChar','buAutoNum','buBlip'].includes(n.localName))
      const runs=children(p).filter(n=>['r','fld','br'].includes(n.localName))
      const text=runs.map(r=>r.localName==='br'?'\n':one(r,'t')?.textContent||'').join('').trim()
      if(!text)continue
      const props=[one(runs[0],'rPr'),...levels.map(l=>one(l,'defRPr')),one(p,'endParaRPr')].filter(Boolean)
      const inherited=(nodes,k)=>nodes.map(n=>attr(n,k)).find(v=>v!=null)
      const numbered=bullet?.localName==='buAutoNum'
      result.push({text,lvl,bullet:bullet?bullet.localName!=='buNone':lvl>0,numbered,
        size:clamp(inherited(props,'sz')/100|| (title?32:18),3,300),
        align:inherited(levels,'algn'),bold:yes(inherited(props,'b')),italic:yes(inherited(props,'i')),
        ink:props.map(n=>color(one(n,'solidFill'))).find(Boolean)})
    }
    return result
  }
  function tableOf(tbl,color){
    const columns=children(one(tbl,'tblGrid'),'gridCol').map(c=>unit(c,'w'))
    const rows=children(tbl,'tr').map(tr=>({
      height:unit(tr,'h'),cells:children(tr,'tc').map(c=>({
        paragraphs:paragraphs(one(c,'txBody'),[],color),
        fill:color(one(one(c,'tcPr'),'solidFill')),merged:yes(attr(c,'vMerge'))||yes(attr(c,'hMerge')),
        span:clamp(attr(c,'gridSpan'),1,100),down:clamp(attr(c,'rowSpan'),1,500)
      }))
    }))
    if(rows.length>500||columns.length>100||rows.some(r=>r.cells.length>100))fail('size')
    return {rows,columns}
  }
  const tree=file=>one(one(file?.root,'cSld'),'spTree')
  const placeholder=node=>first(one(node,'nvSpPr')||one(node,'nvPicPr')||one(node,'nvGraphicFramePr'),'ph')
  const supportedShapes=new Set(['rect','ellipse','roundRect','line','straightConnector1','triangle','diamond','leftArrow','rightArrow','chevron'])
  function placeholders(file){
    const map=new Map()
    for(const shape of children(tree(file),'sp')){
      const ph=placeholder(shape)
      if(!ph)continue
      map.set('idx'+(attr(ph,'idx')||0),shape)
      map.set(attr(ph,'type')||'obj',shape)
    }
    return map
  }
  function transform(n){return one(one(n,'spPr')||one(n,'grpSpPr')||n,'xfrm')}
  function bounds(xf){
    const off=one(xf,'off'),ext=one(xf,'ext')
    return {x:unit(off,'x'),y:unit(off,'y'),w:unit(ext,'cx'),h:unit(ext,'cy'),
      rotate:clamp(attr(xf,'rot'),-21600000,21600000)*Math.PI/10800000,flipX:yes(attr(xf,'flipH')),flipY:yes(attr(xf,'flipV'))}
  }
  async function parseSlide(file,part,number,width,height){
    const layout=await part(file.byType('slideLayout')),master=await part(layout?.byType('slideMaster'))
    const theme=await part(master?.byType('theme')),color=colors(theme?.root)
    const layoutPH=placeholders(layout),masterPH=placeholders(master)
    const slide={number,hidden:no(attr(file.root,'show')),layers:[],texts:[],pictures:[],tables:[],notes:[],partial:false}
    let candidate
    const notes=await part(file.byType('notesSlide'))
    for(const shape of children(tree(notes),'sp')){
      const type=attr(placeholder(shape),'type')
      if(type&&type!=='body')continue
      slide.notes.push(...paragraphs(one(shape,'txBody'),[],color))
    }
    async function shapes(src,parent,depth=0){
      if(depth>24)fail('size')
      const items=[]
      for(const shape of children(parent)){
        const kind=shape.localName
        if(['nvGrpSpPr','grpSpPr','extLst'].includes(kind))continue
        const ph=placeholder(shape)
        if(ph&&src!==file||yes(attr(first(shape,'cNvPr'),'hidden')))continue
        if(!['grpSp','sp','cxnSp','pic','graphicFrame'].includes(kind)){slide.partial=true;continue}
        const model=ph&&layoutPH.get('idx'+(attr(ph,'idx')||0))
        const type=attr(ph,'type')||attr(placeholder(model),'type')||'obj'
        const title=['title','ctrTitle'].includes(type)
        const base=ph&&masterPH.get(title?'title':type==='obj'?'body':type)
        const xf=transform(shape)||transform(model)||transform(base)
        const box=bounds(xf),sp=one(shape,'spPr'),style=one(shape,'style')
        if(!xf){
          Object.assign(box,{x:width*.06,y:height*(title ? .04 : .23),w:width*.88,h:height*(title ? .17 : .68)})
        }
        if(kind==='grpSp'){
          const off=one(xf,'chOff'),ext=one(xf,'chExt')
          items.push({...box,items:await shapes(src,shape,depth+1),cx:unit(off,'x'),cy:unit(off,'y'),cw:unit(ext,'cx'),ch:unit(ext,'cy')})
          continue
        }
        const node={...box}
        const table=first(shape,'tbl')
        if(table){
          node.table=tableOf(table,color)
          if(src===file)slide.tables.push(node.table)
        }else if(kind==='graphicFrame'){
          slide.partial=true
          continue
        }else{
          const fill=one(shape,'blipFill')||one(sp,'blipFill'),line=one(sp,'ln')
          if(fill){
            node.blob=await src.image(one(fill,'blip'))
            if(node.blob){
              const crop=one(fill,'srcRect')
              node.crop=['l','t','r','b'].map(k=>clamp(attr(crop,k),0,100000)/100000)
              if(src===file)slide.pictures.push(node.blob)
            }else slide.partial=true
          }
          node.shape=kind==='cxnSp'?'line':attr(one(sp,'prstGeom'),'prst')
          if(node.shape&&!supportedShapes.has(node.shape))slide.partial=true
          node.fill=one(sp,'noFill')?null:color(one(sp,'solidFill'))||color(one(style,'fillRef'))
          node.pen=one(line,'noFill')?null:color(one(line,'solidFill'))||color(one(style,'lnRef'))
          node.line=unit(line,'w')||1
          if(one(sp,'custGeom')||one(sp,'gradFill')||one(sp,'pattFill'))slide.partial=true
          const body=one(shape,'txBody')
          const defaults=[one(one(model,'txBody'),'lstStyle'),one(one(master?.root,'txStyles'),title?'titleStyle':ph?'bodyStyle':'otherStyle')]
          node.texts=paragraphs(body,defaults,color,title)
          node.anchor=attr(one(body,'bodyPr'),'anchor')||attr(first(model,'bodyPr'),'anchor')||attr(first(base,'bodyPr'),'anchor')
          node.ink=color(one(style,'fontRef'))
          if(src===file&&node.texts.length&&!['dt','ftr','sldNum','hdr'].includes(type)){
            if(title&&!slide.title)slide.title=node.texts.map(p=>p.text).join(' ')
            else{
              slide.texts.push(node.texts)
              // Some authors draw a title in a regular text box. Only promote
              // a prominent single line at the top if there is no formal title.
              const p=node.texts[0]
              if(!ph&&!depth&&xf&&box.y<=height*.17&&node.texts.length===1&&!p.bullet&&
                p.text.length<=160&&p.size>=22&&p.size>(candidate?.[0].size||0))candidate=node.texts
            }
          }
        }
        items.push(node)
      }
      return items
    }
    const sources=[master,layout,file].filter(Boolean)
    for(const src of sources){
      const bg=one(one(src.root,'cSld'),'bg')
      if(bg){
        slide.background=color(one(one(bg,'bgPr'),'solidFill'))||color(one(bg,'bgRef'))
        slide.wallpaper=await src.image(first(bg,'blip'))
      }
      if(src===master&&(no(attr(file.root,'showMasterSp'))||no(attr(layout?.root,'showMasterSp'))))continue
      slide.layers.push(...await shapes(src,tree(src)))
    }
    if(!slide.title&&candidate){
      slide.title=candidate[0].text
      slide.texts.splice(slide.texts.indexOf(candidate),1)
    }
    return slide
  }
  async function open(file,signal){
    if(!/\.pptx$/i.test(file.name)||!file.size)fail()
    if(file.size>50000000)fail('size')
    const part=documentParts(archive(await file.arrayBuffer()),signal)
    const main=await part('ppt/presentation.xml')
    if(main.root.localName!=='presentation')fail()
    const sz=one(main.root,'sldSz'),width=unit(sz,'cx')||720,height=unit(sz,'cy')||540
    const ids=children(one(main.root,'sldIdLst'),'sldId')
    if(!ids.length||width<=0||height<=0)fail()
    if(ids.length>500||width/height>10||height/width>10)fail('size')
    const slides=[],seen=new Set()
    for(const id of ids){
      const path=main.find(relId(id),'slide')
      if(!path||seen.has(path))fail()
      seen.add(path)
      const slide=await part(path)
      if(slide.root.localName!=='sld')fail()
      slides.push(await parseSlide(slide,part,slides.length+1,width,height))
      if(slides.length%10===0)await new Promise(resolve=>setTimeout(resolve,0))
      signal?.throwIfAborted()
    }
    return {name:file.name,slides,width,height}
  }
  return {open}
})()
