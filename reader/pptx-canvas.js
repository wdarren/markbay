'use strict'
// Paint in PowerPoint points. Thumbnails, the reading surface and PNG captures
// share the same static renderer, independent of pane width and zoom.
const PptxCanvas=(()=>{
  function shape(ctx,n){
    const {w,h}=n
    ctx.beginPath()
    switch(n.shape){
      case 'ellipse':ctx.ellipse(w/2,h/2,w/2,h/2,0,0,2*Math.PI);break
      case 'roundRect':ctx.roundRect(0,0,w,h,Math.min(w,h)/6);break
      case 'line':case 'straightConnector1':ctx.moveTo(0,0);ctx.lineTo(w,h);break
      case 'triangle':ctx.moveTo(w/2,0);ctx.lineTo(w,h);ctx.lineTo(0,h);ctx.closePath();break
      case 'diamond':ctx.moveTo(w/2,0);ctx.lineTo(w,h/2);ctx.lineTo(w/2,h);ctx.lineTo(0,h/2);ctx.closePath();break
      case 'rightArrow':case 'leftArrow':case 'chevron':{
        const d=Math.min(w*.38,h*.55),a=n.shape==='chevron'?0:h/4
        ctx.save()
        if(n.shape==='leftArrow'){ctx.translate(w,0);ctx.scale(-1,1)}
        ctx.moveTo(0,a);ctx.lineTo(w-d,a);ctx.lineTo(w-d,0);ctx.lineTo(w,h/2)
        ctx.lineTo(w-d,h);ctx.lineTo(w-d,h-a);ctx.lineTo(0,h-a)
        if(!a)ctx.lineTo(d,h/2)
        ctx.closePath();ctx.restore();break
      }
      default:ctx.rect(0,0,w,h)
    }
    if(n.fill){ctx.fillStyle=n.fill;ctx.fill()}
    if(n.pen){ctx.lineWidth=n.line;ctx.strokeStyle=n.pen;ctx.stroke()}
  }
  function write(ctx,n){
    const pad=Math.min(6,n.w*.05),width=n.w-2*pad,rows=[]
    let height=0,number=0
    for(const p of n.texts){
      const font=(p.italic?'italic ':'')+(p.bold?'bold ':'')+p.size+'px Arial, "Microsoft JhengHei", sans-serif'
      ctx.font=font
      const indent=Math.min(width*.6,p.lvl*p.size*1.25)
      const prefix=p.numbered?++number+'. ':p.bullet?'• ':''
      const lineHeight=1.16*p.size
      for(const line of (prefix+p.text).split('\n')){
        let text='',used=0
        const add=()=>{
          if(!text)return
          rows.push({text:text.trimEnd(),font,indent,offset:height+lineHeight/2,p})
          height+=lineHeight;text='';used=0
        }
        for(const word of line.match(/[\x21-\x7e]+\s*|./gu)||[]){
          const w=ctx.measureText(word).width
          if(used+w>width-indent)add()
          if(used||word.trim()){text+=word;used+=w}
          if(height>Math.max(n.h*3,600))break
        }
        add()
      }
    }
    const scale=Math.min(1,n.h/Math.max(height,1))
    ctx.save()
    ctx.translate(0,n.anchor==='ctr'?(n.h-height*scale)/2:n.anchor==='b'?n.h-height*scale:0)
    ctx.scale(1,scale);ctx.textBaseline='middle'
    for(const {text,font,indent,offset,p} of rows){
      ctx.font=font;ctx.fillStyle=p.ink||n.ink||'#212529'
      ctx.textAlign=p.align==='ctr'?'center':p.align==='r'?'right':'left'
      const x=p.align==='ctr'?n.w/2:p.align==='r'?n.w-pad:pad+indent
      ctx.fillText(text,x,offset,width-indent)
    }
    ctx.restore()
  }
  function table(ctx,{w,h,table}){
    const {columns,rows}=table
    const edges=(sizes,total)=>{
      const sum=sizes.reduce((a,b)=>a+b,0),out=[0]
      for(const size of sizes)out.push(out.at(-1)+total*(sum?size/sum:1/sizes.length))
      return out
    }
    const x=edges(columns.length?columns:Array(rows[0]?.cells.length||0).fill(1),w)
    const y=edges(rows.map(row=>row.height),h)
    rows.forEach((r,i)=>r.cells.forEach((cell,j)=>{
      if(cell.merged||j>=x.length-1)return
      const width=(x[j+cell.span]??w)-x[j],height=(y[i+cell.down]??h)-y[i]
      ctx.save();ctx.translate(x[j],y[i])
      ctx.fillStyle=cell.fill||(i%2?'#ffffff':'#e4ecf6');ctx.fillRect(0,0,width,height)
      ctx.strokeStyle='#bcc7d4';ctx.lineWidth=.65;ctx.strokeRect(0,0,width,height)
      write(ctx,{texts:cell.paragraphs,w:width,h:height,anchor:'ctr'})
      ctx.restore()
    }))
  }
  async function paint(deck,slide,limit=1800,signal){
    const scale=limit/Math.max(deck.width,deck.height)
    const canvas=document.createElement('canvas')
    canvas.width=Math.round(deck.width*scale);canvas.height=Math.round(deck.height*scale)
    const ctx=canvas.getContext('2d',{alpha:false})
    ctx.scale(canvas.width/deck.width,canvas.height/deck.height)
    ctx.fillStyle=slide.background||'white';ctx.fillRect(0,0,deck.width,deck.height)
    async function picture(blob,w,h,[l,t,r,b]=[0,0,0,0]){
      if(l+r>=1||t+b>=1)return
      let bitmap
      try{
        bitmap=await createImageBitmap(blob)
        const iw=bitmap.width,ih=bitmap.height
        ctx.drawImage(bitmap,iw*l,ih*t,iw*(1-l-r),ih*(1-t-b),0,0,w,h)
      }catch{slide.partial=true}
      finally{bitmap?.close()}
    }
    async function draw(nodes){
      for(const n of nodes){
        signal?.throwIfAborted()
        const {w,h}=n
        if(w<0||h<0)continue
        ctx.save()
        ctx.translate(n.x+w/2,n.y+h/2);ctx.rotate(n.rotate)
        ctx.scale(n.flipX?-1:1,n.flipY?-1:1);ctx.translate(-w/2,-h/2)
        if(n.items){
          ctx.scale(n.cw?w/n.cw:1,n.ch?h/n.ch:1)
          ctx.translate(-n.cx,-n.cy)
          await draw(n.items)
        }else if(n.table)table(ctx,n)
        else{
          shape(ctx,n)
          if(n.blob)await picture(n.blob,w,h,n.crop)
          if(n.texts?.length&&w&&h)write(ctx,n)
        }
        ctx.restore()
      }
    }
    if(slide.wallpaper)await picture(slide.wallpaper,deck.width,deck.height)
    await draw(slide.layers)
    return canvas
  }
  function capture(canvas,rect){
    if(rect){
      const crop=document.createElement('canvas')
      crop.width=Math.max(1,Math.round(rect.w*canvas.width))
      crop.height=Math.max(1,Math.round(rect.h*canvas.height))
      crop.getContext('2d').drawImage(canvas,rect.x*canvas.width,rect.y*canvas.height,rect.w*canvas.width,rect.h*canvas.height,0,0,crop.width,crop.height)
      canvas=crop
    }
    return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('png')),'image/png'))
  }
  return {paint,capture}
})()
