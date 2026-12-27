// Tiny synthetic OPC package, no external files or Office installation required.
import {crc32,deflateRawSync} from 'node:zlib'
export const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
function pack(parts){
  const local=[],index=[]
  let offset=0
  for(const [path,value] of Object.entries(parts)){
    const name=Buffer.from(path),raw=Buffer.from(value),store=Buffer.isBuffer(value)
    const payload=store?raw:deflateRawSync(raw)
    const h=Buffer.alloc(30),c=Buffer.alloc(46)
    h.writeUInt32LE(0x04034b50);h.writeUInt16LE(20,4);h.writeUInt16LE(store?0:8,8)
    h.writeUInt32LE(crc32(raw),14);h.writeUInt32LE(payload.length,18)
    h.writeUInt32LE(raw.length,22);h.writeUInt16LE(name.length,26)
    c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);h.copy(c,6,4,30);c.writeUInt32LE(offset,42)
    local.push(h,name,payload);index.push(c,name);offset+=h.length+name.length+payload.length
  }
  const directory=Buffer.concat(index),end=Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(index.length/2,8);end.writeUInt16LE(index.length/2,10)
  end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16)
  return Buffer.concat([...local,directory,end])
}
const xmlns='xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
const rels=rows=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+rows.map(([id,type,to,mode='Internal'])=>
  `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${to}" TargetMode="${mode}"/>`).join('')+'</Relationships>'
const para=(s,prop='')=>`<a:p>${prop}<a:r><a:t>${s}</a:t></a:r></a:p>`
const shape=(type,text)=>`<p:sp><p:nvSpPr><p:nvPr><p:ph type="${type}"/></p:nvPr></p:nvSpPr><p:txBody>${text}</p:txBody></p:sp>`
const tree=s=>'<p:cSld><p:spTree>'+s+'</p:spTree></p:cSld>'
const slide=(title,extra='',hidden=false)=>`<p:sld ${xmlns} show="${hidden?0:1}">${tree(shape('title',para(title))+extra)}</p:sld>`
const cell=s=>'<a:tc><a:txBody>'+para(s)+'</a:txBody></a:tc>'
const table='<p:graphicFrame><p:xfrm><a:off x="0" y="3500000"/><a:ext cx="5000000" cy="900000"/></p:xfrm><a:graphic><a:graphicData><a:tbl><a:tr>'+cell('Place')+cell('Time')+'</a:tr><a:tr>'+cell('Wind | Sea')+cell('08:30')+'</a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>'
const image='<p:pic><p:blipFill><a:blip r:embed="photo"/></p:blipFill><p:spPr><a:xfrm><a:off x="6500000" y="2000000"/><a:ext cx="1500000" cy="1500000"/></a:xfrm></p:spPr></p:pic>'
const text=shape('body',para('Ferry','<a:pPr><a:buChar char="•"/></a:pPr>')+para('Map','<a:pPr lvl="1"><a:buChar char="•"/></a:pPr>'))
export function fixture({pictures=1,prefix='',source='Island',flip=false,drawn=false}={}){
  const normal='<p:sp><p:spPr><a:xfrm><a:off x="150000" y="110000"/><a:ext cx="6000000" cy="700000"/></a:xfrm></p:spPr><p:txBody><a:p><a:r><a:rPr sz="2600"/><a:t>Field guide</a:t></a:r></a:p></p:txBody></p:sp>'
  return pack({
    'ppt/presentation.xml':prefix+`<p:presentation ${xmlns}><p:sldIdLst><p:sldId id="256" r:id="first"/><p:sldId id="257" r:id="hidden"/><p:sldId id="258" r:id="last"/></p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/></p:presentation>`,
    'ppt/_rels/presentation.xml.rels':rels([['first','slide','slides/slide2.xml'],['last','slide','/ppt/slides/slide1.xml'],['hidden','slide','slides/slide3.xml']]),
    'ppt/slides/slide1.xml':slide('潮汐',image.replace('photo','external')),
    'ppt/slides/slide2.xml':drawn?slide('',normal+text):slide(source,text+table+image.repeat(pictures)),
    'ppt/slides/slide3.xml':slide('Secret slide','',true),
    'ppt/slides/_rels/slide2.xml.rels':rels([['photo','image','../media/coast.png'],['notes','notesSlide','../notesSlides/notesSlide2.xml']]),
    'ppt/slides/_rels/slide1.xml.rels':rels([['external','image','https://example.invalid/leak.png','External']]),
    'ppt/notesSlides/notesSlide2.xml':`<p:notes ${xmlns}>${tree(shape('body',para('Private rehearsal'))+shape('sldNum',para('FOOTER')))}</p:notes>`,
    'ppt/media/coast.png':flip?Buffer.from('not a picture'):png
  })
}
