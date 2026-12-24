import {material} from '../../library.mjs'
import {storeImageAsset} from './asset-api.mjs'
import {readFile} from 'node:fs/promises'
import sharp from 'sharp'

const itemView=({path,thumb,...item})=>item
export async function mediaRequest(req,res,json){
 const params=new URL(req.url,'http://localhost').searchParams
 const op=params.get('op'),id=params.get('id')
 try{
  if(req.method==='GET'){
   if(!id)return json(200,{items:(await material('list')).items.map(itemView)})
   const {path}=await material('place',{id})
   const bytes=op==='thumb'?await sharp(path).resize(320,270,{fit:'inside',withoutEnlargement:true}).webp({quality:84}).toBuffer():await readFile(path)
   res.writeHead(200,{'Content-Type':op==='thumb'?'image/webp':'image/png','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'})
   return res.end(bytes)
  }
  if(req.method!=='POST'||req.headers.origin!=='http://'+req.headers.host)return json(403,{error:'来源无效'})
  if(op==='upload'){
   const parts=[];let total=0
   for await(const part of req){
    total+=part.length
    if(total>50*1024*1024)return json(413,{error:'单张图片不能超过 50 MB。'})
    parts.push(part)
   }
   const item=await material('upload',{source:Buffer.concat(parts),name:params.get('name'),category:params.get('category')})
   return json(200,{item:itemView(item)})
  }
  if(op==='insert'){
   const {path}=await material('place',{id})
   const asset=await storeImageAsset(await readFile(path),'image/png')
   return json(200,{url:asset.url})
  }
  if(!['cut','scale','label'].includes(op)||!id)return json(400,{error:'请选择素材。'})
  const result=await material(op,{id,name:params.get('name'),category:params.get('category'),factor:Number(params.get('factor'))})
  return json(200,{item:itemView(result)})
 }catch(e){
  const message=e.code==='ENOENT'?'找不到这份素材，请刷新后重试。':/^[\u4e00-\u9fff]/.test(e.message)?e.message:'图片处理失败，请确认图片可正常打开且不超过 4800 万像素。'
  return json(400,{error:message})
 }
}
