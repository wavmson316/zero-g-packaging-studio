import sharp from 'sharp'
import fs from 'node:fs'
import {randomUUID} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
const dir=process.env.ZERO_G_WEB==='1'&&process.env.OPENBOX3D_DATA_DIR?path.join(path.dirname(process.env.OPENBOX3D_DATA_DIR),'Materials'):fileURLToPath(new URL('../Data/Materials/',import.meta.url))
function file(id,ext='.png'){
 if(!/^[a-f0-9-]{36}$/.test(id))throw Error('素材编号无效')
 return path.join(dir,id+ext)
}
async function cut(source){
 const {data,info:{width,height}}=await sharp(source,{limitInputPixels:48000000}).toColourspace('srgb').ensureAlpha().raw().toBuffer({resolveWithObject:true})
 const count=width*height, seen=new Uint8Array(count),queue=new Uint32Array(count)
 let end=0
 const corners=[0,width-1,count-width,count-1].map(i=>data.slice(i*4,i*4+3))
 function visit(i){
  if(seen[i])return
  seen[i]=1
  const k=i*4
  const distance=Math.min(...corners.map(c=>Math.max(Math.abs(data[k]-c[0]),Math.abs(data[k+1]-c[1]),Math.abs(data[k+2]-c[2]))))
  if(distance>=47&&data[k+3])return
  data[k+3]*=Math.max(0,(distance-15)/32)
  queue[end++]=i
 }
 for(let x=0;x<width;x++){visit(x);visit(count-width+x)}
 for(let y=0;y<count;y+=width){visit(y);visit(y+width-1)}
 for(let n=0;n<end;n++){
  const i=queue[n]
  if(i%width)visit(i-1)
  if((i+1)%width)visit(i+1)
  if(i>=width)visit(i-width)
  if(i<count-width)visit(i+width)
 }
 if(end>count*.995)throw Error('主体与背景过于接近，请换用对比背景')
 return sharp(data,{raw:{width,height,channels:4}}).png().toBuffer()
}
export async function material(op,options={}){
 fs.mkdirSync(dir,{recursive:true})
 if(op==='list')return {items:fs.readdirSync(dir).filter(n=>n.endsWith('.json')).map(n=>JSON.parse(fs.readFileSync(path.join(dir,n)))).sort((a,b)=>b.time-a.time)}
 if(op==='place')return {path:file(options.id)}
 if(op==='label'){
  const filename=file(options.id,'.json'),item=JSON.parse(fs.readFileSync(filename))
  item.name=String(options.name||'').trim().slice(0,80)||item.name||'未命名'
  item.category=String(options.category||'').trim().slice(0,24)||'未分类'
  const tmp=filename+'.tmp'
  fs.writeFileSync(tmp,JSON.stringify(item));fs.renameSync(tmp,filename)
  return item
 }
 const id=randomUUID()
 const parent=options.id?JSON.parse(fs.readFileSync(file(options.id,'.json'))):null
 let source=options.source||file(options.id)
 if(op==='upload'){
  const meta=await sharp(source,{limitInputPixels:48000000}).metadata()
  if(!['png','jpeg','webp'].includes(meta.format)||(meta.pages||1)!==1)throw Error('请选择静态 PNG、JPG 或 WebP 图片。')
 }
 if(op==='cut'||options.transparent&&(await sharp(source).stats()).channels[3]?.min!==0)source=await cut(source)
 const img=sharp(source,{limitInputPixels:48000000})
 const meta=await img.metadata()
 if(op==='scale'){
  const factor=options.factor===4?4:2
  if(meta.width*meta.height*factor*factor>48000000)throw Error('放大后超过 4800 万像素，请降低倍率')
  img.resize(meta.width*factor,null,{kernel:'lanczos3'}).sharpen()
 }
 if(op==='upload')img.rotate()
 const {width,height}=await img.png().toFile(file(id))
 const thumb=(await sharp(file(id)).resize(144,144,{fit:'contain',background:'#00000000'}).png().toBuffer()).toString('base64')
 const suffix=op==='cut'?' · 抠图':op==='scale'?' · '+(options.factor===4?4:2)+'×':''
 const name=String(options.name||parent?.name||parent?.prompt||(op==='generate'?'AI 插画':'图片')).trim().slice(0,72)+suffix
 const category=String(options.category||parent?.category||(op==='generate'?'AI 插画':'未分类')).trim().slice(0,24)
 const item={id,name,category,width,height,time:Date.now(),prompt:options.prompt?.slice(0,500)||'',parent:options.id,op,thumb}
 fs.writeFileSync(file(id,'.json'),JSON.stringify(item))
 return {...item,path:file(id)}
}
export async function assetLayer(agent,id,panel,width=32){
 let target=file(id)
 if(fs.statSync(target).size>50*1024*1024){
  target=file(id,'.webp')
  if(!fs.existsSync(target)){
   const tmp=file(randomUUID(),'.webp')
   await sharp(file(id)).webp({quality:94,alphaQuality:100}).toFile(tmp)
   if(fs.statSync(tmp).size>50*1024*1024){
    fs.unlinkSync(tmp)
    throw Error('压缩后仍超过工程容量，请选较低倍率')
   }
   fs.renameSync(tmp,target)
  }
 }
 const {layerImage}=await agent.run('asset',{path:target})
 return {kind:'image',name:'AI / '+id.slice(0,8),placement:{panelId:panel,u:.5,v:.5},w:width,h:width*layerImage.imgH/layerImage.imgW,...layerImage}
}
