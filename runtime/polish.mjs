import {createCanvas} from '@napi-rs/canvas'
import {createDesign,inspectProject} from './app/src/agent/design.js'
import {prepareInput} from './app/server/agent-mcp.mjs'
import sharp from 'sharp'
import {join} from 'node:path'
export function audit(input){
 const doc=createDesign(prepareInput.parse(input)),{preflight:p,geometry}=inspectProject(doc)
 const flags=[...p.errors,...p.warnings].map(x=>[x.severity,x.code,x.layerId??'die',x.imageIndex??''].join(':'))
 const blocks=[]
 for(const [i,l] of input.layers.entries()){
  if(l.visible===false||!l.placement||l.placement.across||l.name?.startsWith('字标 /')||!['text','image'].includes(l.kind))continue
  if(l.kind==='image'&&!/^Vector58 \/ (Wordmark|Symbol)$|^V59 \/ Hero$/.test(l.name))continue
  const p=geometry.panels.find(p=>p.panelId===l.placement.panelId)
  if(!p?.local||(l.placement.angle||0)%90)continue
  const r=rect(l,p.local.width,p.local.height)
  for(const b of blocks)if(b.p===p&&(l.kind==='text'||b.text)&&gap(r,b.r)<0)flags.push(`collision:${b.i}:${i}`)
  blocks.push({p,r,i,text:l.kind==='text'})
 }
 return flags
}
export function noRegression(before,after){
 const old=[...before];return after.every(v=>{const i=old.indexOf(v);if(i<0)return false;old.splice(i,1);return true})
}
const ctx=createCanvas(1,1).getContext('2d')
function rect(l,w,h){
 const {u,v,angle=0}=l.placement
 let a=l.w,b=l.h
 if(l.kind==='text'){
  ctx.font=`${l.weight||400} 100px "${l.font}"`;a=ctx.measureText(l.content).width*l.size/100;b=l.size*1.16
 }
 if(Math.abs(angle)===90)[a,b]=[b,a]
 return [u*w-a/2,v*h-b/2,u*w+a/2,v*h+b/2]
}
const gap=(a,b)=>Math.max(a[0]-b[2],b[0]-a[2],a[1]-b[3],b[1]-a[3])
export function compose65(input,d,geo){
 const hero=input.layers.find(l=>l.name==='V59 / Hero');if(!hero)return input
 const id=hero.placement.panelId, title=input.layers.find(l=>l.kind==='text'&&l.placement.panelId===id&&l.content===d.product)
 if(!title||!title.content.trim()||title.content.includes('\n'))return input
 const {width:w,height:h}=geo.panels.find(p=>p.panelId===id).local
 const fixed=input.layers.filter(l=>l!==title&&l.placement.panelId===id&&(l.kind==='text'||/^Vector58 \/ (Wordmark|Symbol)$/.test(l.name)||l===hero)).map(l=>rect(l,w,h))
 const vertical=Math.abs(title.placement.angle)===90,axis=vertical?'u':'v',dim=vertical?w:h
 const fonts=/^[\x20-\x7e]+$/.test(title.content)?[title.font,...(vertical?['Barlow Condensed Bold','Anton']:['DM Serif Display','Barlow Bold'])]:[title.font]
 const base=audit(input),choices=[]
 for(const [rank,font] of [...new Set(fonts)].entries())for(const shift of [0,-.025,.025,-.05,.05,-.075,.075]){
  const l=structuredClone(title);l.font=font;l.placement[axis]+=shift
  for(l.size=Math.min((vertical?h:w)*.125,dim*.14);l.size>=Math.max(2.2,title.size*.5);l.size*=.93){
   const r=rect(l,w,h),air=Math.min(r[0],r[1],w-r[2],h-r[3],...fixed.map(b=>gap(r,b)))
   if(air<3.5||vertical&&(r[1]<h*.15||r[3]>h*.71))continue
   const coverage=(vertical?r[3]-r[1]:r[2]-r[0])/(vertical?h:w)
   choices.push({l:structuredClone(l),score:Math.min(coverage,.78)*9+Math.min(air,8)*.17-9*Math.abs(shift)-rank*.35+Math.min(1,l.size/8)});break
  }
 }
 for(const c of choices.sort((a,b)=>b.score-a.score).slice(0,10)){
  const test={...input,layers:input.layers.map(l=>l===title?c.l:l)}
  try{if(noRegression(base,audit(test)))return test}catch{}
 }
 return input
}
export async function assess(model,provider,prompt,views,folder,i,check,send){
 for(let n=0;n<2;n++){
  check()
  try{
   let images=views
   if(n){
    const tiles=[];let top=0
    for(const f of views){const {data,info}=await sharp(f).resize({width:1600,withoutEnlargement:true}).jpeg({quality:91}).toBuffer({resolveWithObject:true});tiles.push({input:data,left:0,top});top+=info.height}
    const file=join(folder,i+'-comparison.jpg');await sharp({create:{width:1600,height:top,channels:3,background:'#eee'}}).composite(tiles).jpeg({quality:91}).toFile(file);images=[file]
   }
   const r=await model(provider,prompt+(n?' Images stacked vertically in stated order. Return valid compact JSON only.':''),{images});check()
   if(typeof r?.score==='string'&&/^\d{1,3}$/.test(r.score))r.score=Number(r.score)
   if(!(Number.isFinite(r?.score)&&r.score>=0&&r.score<=100&&Array.isArray(r.issues)&&Array.isArray(r.tools)&&r.tools.length<=8))throw Error('视觉模型返回格式不完整')
   return r
  }catch(e){check();if(n||/401|403|429/.test(e.message))throw e;send({phase:'视觉请求未完成，改用单张对照图重试'})}
 }
}

export function die65(input,request=''){
 if(input.action!=='create'||input.tpl!=='rte'||input.box?.parameterValues!=null||/肩高|肩部|刀模|刀版|shoulder|dieline/i.test(request))return input
 const before=audit(input)
 if(!before.some(v=>v.includes(':DIE_MIN_CLEARANCE:')))return input
 const candidate={...input,box:{...input.box,parameterValues:{tuckShoulderRise:1}}}
 try{
  const after=audit(candidate)
  return !after.some(v=>v.includes(':DIE_MIN_CLEARANCE:'))&&noRegression(before,after)?candidate:input
 }catch{return input}
}

