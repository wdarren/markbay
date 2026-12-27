'use strict'
// One policy shared by the editor, PDF crops and slide snapshots. The quality
// setting lasts only in this tab. Extracted originals bypass this pipeline.
const Attachments=(()=>{
  const {limits,capacity}=FolioModel
  const text=(zh,en)=>mbText.isEnglish()?en:zh
  const mb=n=>n&&n<10000?'<0.01':String(Number((n/1e6).toFixed(2)))
  let original=false
  const reason=code=>({
    single:text('單張圖片上限 10 MB，PDF 附件上限 6.2 MB。','Limit per image is 10 MB and per attached PDF is 6.2 MB.'),
    count:text('單次最多 100 個新附件。請減少附件數量。','Limit of 100 new attachments. Remove some attachments.'),
    total:text('新附件合計超過 50 MB。請減少圖片或選擇自動壓縮。','New attachments exceed 50 MB. Remove images or use automatic compression.')
  })[code]
  function check(extra){
    let {bytes,count}=work.usage()
    if(bytes>limits.bytes)return reason('total')
    if(count>limits.count)return reason('count')
    for(const item of extra){
      const code=capacity(bytes,count,item)
      if(code)return reason(code)
      bytes+=item.size;count++
    }
    return ''
  }
  async function prepare(blob){
    // Preserve animated formats and avoid re-encoding existing WebP files.
    if(original||!/^image\/(png|jpeg)$/.test(blob.type)||!window.createImageBitmap||!blob.arrayBuffer)return blob
    let bitmap,canvas
    try{
      if(blob.type==='image/png'){
        // acTL occurs before the first IDAT of an animated PNG.
        const bytes=new DataView(await blob.slice(0,1_048_576).arrayBuffer())
        for(let i=8;i+12<=bytes.byteLength;i+=12+bytes.getUint32(i)){
          const tag=bytes.getUint32(i+4)
          if(tag===0x6163544c)return blob
          if(tag===0x49444154)break
          if(i+bytes.getUint32(i)+24>bytes.byteLength)return blob
        }
      }
      bitmap=await createImageBitmap(blob)
      const scale=Math.min(1,1920/Math.max(bitmap.width,bitmap.height))
      canvas=document.createElement('canvas')
      canvas.width=Math.max(1,Math.round(bitmap.width*scale))
      canvas.height=Math.max(1,Math.round(bitmap.height*scale))
      const ctx=canvas.getContext('2d')
      ctx.imageSmoothingQuality='high'
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
      const out=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',0.9))
      return out?.type==='image/webp'&&out.size&&out.size<blob.size?out:blob
    }catch{return blob}
    finally{bitmap?.close();if(canvas)canvas.width=canvas.height=0}
  }
  function status(){
    const meter=$('capacity'),quality=$('quality')
    meter.hidden=quality.hidden=!work||!canEdit()
    if(meter.hidden)return
    const {bytes,count,images,excluded}=work.usage()
    meter.textContent=images+text(' 圖',' img')+' · '+mb(bytes)+' / 50 MB'
    meter.title=text('新附件','New attachments')+' '+count+' / 100 · '+text('已排除','Excluded')+' '+excluded
    meter.classList.toggle('nearLimit',bytes>=limits.bytes*.9||count>=90)
    quality.textContent=original?text('保留原圖','Original'):text('自動壓縮','Auto WebP')
    quality.setAttribute('aria-pressed',String(original))
    quality.title=original?text('點選以自動壓縮之後插入的圖片','Click to optimize future images'):text('點選以保留之後插入的原圖','Click to keep future images at original quality')
  }
  $('capacity').onclick=()=>changesPanel()
  $('quality').onclick=()=>{
    original=!original;status()
    toast(original?text('後續插入的圖片與截圖保留原始畫質。','Future images and captures keep original quality.'):
      text('後續圖片自動壓縮為 WebP，品質 90%，長邊最多 1920 px。','Auto WebP for future images, 90% quality, up to 1920 px.'))
  }
  function summary(box,confirm=false){
    const {bytes,count,excluded,saved}=work.usage()
    if(!count&&!excluded)return
    const panel=el('div','usage')
    const row=el('div','usageRow')
    row.append(el('strong','',text('新附件 ','New attachments ')+count+' / 100'),
      el('span','',mb(bytes)+' / 50 MB · '+text('剩餘 ','Free ')+mb(Math.max(0,limits.bytes-bytes))+' MB'))
    const meter=el('progress')
    meter.max=limits.bytes;meter.value=bytes
    meter.setAttribute('aria-label',text('附件用量','Attachment usage'))
    panel.append(row,meter)
    if(excluded)panel.append(el('div','',text('已排除未引用的新圖片 ','Excluded unreferenced images ')+excluded+' · '+mb(saved)+' MB'))
    if(confirm&&count)panel.append(el('div','',text('確認後分批傳送附件，全部成功才更新分支。中斷時 GitHub 可能已收到部分圖檔。','Confirmation uploads attachments in batches. The branch updates only after success. GitHub may receive some files even if interrupted.')))
    box.append(panel)
  }
  return {reason,check,prepare,status,summary}
})()
