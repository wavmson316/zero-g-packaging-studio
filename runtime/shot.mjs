import {randomUUID} from 'node:crypto'
import sharp from 'sharp'
let active
export function stopShot(){active?.cancel()}
export function receiveShot(req){
 if(active&&req.shotId===active.id)active.receive(req)
}
export async function shoot(doc,file,send,cycles=false){
 let png='',projectionError,cyclesError
 const id=randomUUID()
 const bytes=await new Promise((resolve,reject)=>{
  let data=''
  const end=()=>{clearTimeout(timer);active=null}
  const cancel=()=>{end();send({abortShot:id});reject(Error('3D 成盒渲染未完成'))}
  const timer=setTimeout(cancel,cycles?340000:95000)
  active={id,cancel,receive(r){
   if(r.retry){send({phase:'Blender 本机连接中断，正在重试…'});return}
   if(r.png){if(png.length>27000000)return cancel();png+=r.png;return}
   if(r.cyclesError){cyclesError=r.cyclesError;return}
   if(r.projectionError!=null){projectionError=r.projectionError;return}
   if(r.failed||data.length>6000000)return cancel()
   if(r.done){end();resolve(Buffer.from(data,'base64'))}
   else if(typeof r.chunk==='string')data+=r.chunk
  }}
  send({shotId:id,doc,cycles})
 })
 const opts={limitInputPixels:3000000}
 const meta=await sharp(bytes,opts).metadata()
 if(meta.width!==2400||meta.height!==1200||meta.format!=='jpeg')throw Error('渲染尺寸错误')
 for(let y=0;y<2;y++)for(let x=0;x<4;x++){
  const sample=await sharp(bytes,opts).extract({left:x*600+85,top:y*600+85,width:430,height:430}).resize(80).raw().toBuffer()
  if(!sample.some(v=>Math.abs(v-sample[0])>10))throw Error('成盒视图为空')
 }
 let composite=sharp(bytes,opts)
 const output=file.replace(/-3D[.]jpg$/,'-Cycles.png')
 if(cycles&&png&&Number.isFinite(projectionError)){
  const buf=Buffer.from(png,'base64')
  const meta=await sharp(buf).metadata()
  if(meta.format!=='png'||!meta.width)throw Error('Cycles 未返回有效图像')
  await sharp(buf).png().toFile(output)
  const tile=await sharp(buf).resize(1200,1200,{fit:'contain',background:'#e4e5e7'}).png().toBuffer()
  composite=sharp({create:{width:3600,height:1200,channels:3,background:'#e4e5e7'}}).composite([{input:bytes,left:0,top:0},{input:tile,left:2400,top:0}])
 }
 await composite.jpeg({quality:94}).toFile(file)
 return {cycles:!!(cycles&&png&&Number.isFinite(projectionError)),projectionError,cyclesError,output}
}
