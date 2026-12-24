import {store} from '../state/store.js'
import {geomOf} from '../dieline/geom.js'
import {allocateLayerIds} from '../design/identity.js'
import {panelIdentity} from '../design/layerNavigation.js'
import {placeLayer, placementFrame} from '../design/panelPlacement.js'
import {localPoint} from '../design/panelSpace.js'
import {pointInPolygon} from '../design/containers.js'

export const mediaUrl=opts=>'/api/studio-media?'+new URLSearchParams(opts)
export async function mediaRequest(opts={},file){
 const r=await fetch(mediaUrl(opts),opts.op?{method:'POST',body:file}:{cache:'no-store'})
 const data=await r.json()
 if(!r.ok||data.error)throw Error(data.error||'素材加载失败')
 return data
}
export const titleOf=item=>item.name||item.prompt?.slice(0,40)||'图片素材'
export function facesOf(g){
 return (g?.panels||[]).filter(p=>!['glue','structural'].includes(p.role)&&p.panelId&&p.pts?.length>=3).map((p,i)=>{
  const {face,part}=panelIdentity(g,p)
  const name=/[\u4e00-\u9fff]/.test(face)?face:'盒面 '+(i+1)
  return {...p,caption:part&&part!=='盒身'?part+' · '+name:name}
 })
}
let dragged
export function startMediaDrag(e,item){
 dragged={item,projectId:store.get().projectId}
 e.dataTransfer.effectAllowed='copy'
 e.dataTransfer.setData('application/x-zero-g-media',item.id)
 requestAnimationFrame(()=>{if(dragged)document.body.classList.add('zg-dragging-media')})
}
export function stopMediaDrag(){dragged=null;document.body.classList.remove('zg-dragging-media')}
export const hasMedia=e=>!!dragged&&Array.from(e.dataTransfer.types).includes('application/x-zero-g-media')
const notify=(message,ok=false)=>window.dispatchEvent(new CustomEvent('zg-placement',{detail:{message,ok}}))
export function dropMedia(e,panelId,point){
 e.preventDefault()
 const current=dragged
 stopMediaDrag()
 if(!current||current.projectId!==store.get().projectId||!panelId)return notify('请拖到包装盒的可印刷面上。')
 return insertMedia(current.item,panelId,point)
}
export async function insertMedia(item,panelId,point){
 const initial=store.get(),g=geomOf(initial,store.mat().t)
 try{
  const face=facesOf(g).find(p=>p.panelId===panelId)
  if(!initial.projectId||!face)throw Error('请先打开工程，选择可印刷的盒面。')
  if(point&&(!pointInPolygon(point,face.pts)||g.holes?.some(h=>pointInPolygon(point,h.pts))))throw Error('请避开开孔，拖到可印刷区域。')
  const panel=face.up?face:{...face,up:'top'}
  const frame=placementFrame(panel),{width,height}=frame
  const [x,y]=point?localPoint(frame,...point):[width/2,height/2]
  const scale=Math.min(width*.55/item.width,height*.55/item.height)
  const w=item.width*scale,h=item.height*scale
  const center=(x,w,max)=>Math.min(max-w/2,Math.max(w/2,x))/max
  const {url}=await mediaRequest({op:'insert',id:item.id})
  const img=new Image()
  img.src=url
  await img.decode()
  const s=store.get()
  if(initial.projectId!==s.projectId||!document.querySelector('.workspace-header')||geomOf(s,store.mat().t)!==g)throw Error('工程或盒型已变化，请重新放置。')
  const {ids:[id],seq}=allocateLayerIds(s)
  const name=titleOf(item)
  const layer=placeLayer({id,kind:'image',name,content:name,imgSrc:url,img,imgW:img.naturalWidth,imgH:img.naturalHeight,pxw:img.naturalWidth,w,h,
   placement:{panelId,u:center(x,w,width),v:center(y,h,height)},finish:'none',visible:true},{panels:[panel]})
  // Save the resolved position, so normal artwork controls can move the layer.
  delete layer.placement
  store.historyBoundary()
  store.set({layers:[...s.layers,layer],sel:id,seq,picked:null,...(!['three','design','material'].includes(s.view)?{view:'design'}:{})})
  store.historyBoundary()
  notify('已放入'+face.caption+'，可在图稿中移动或撤销。',true)
 }catch(e){notify(e.message||'放置失败，请重试。')}
}
