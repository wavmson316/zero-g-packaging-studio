import {layOut,normalized} from './layout56.mjs'
import {faces,template,dimensions} from './catalog-tools.mjs'
// V5 portable implementation of wrap.py + direction.py. Units are millimetres.
import {createCanvas,GlobalFonts} from '@napi-rs/canvas'
import fs from 'node:fs'
import {join} from 'node:path'
const context=createCanvas(1,1).getContext('2d')
const installed=new Set(['Noto Sans SC','Noto Serif SC'])
function register(root){
 if(installed.size>2)return
 for(const font of JSON.parse(fs.readFileSync(join(root,'Agent','fonts.json'),'utf8'))){
  const p=join(root,'runtime','dist','local',font.file.replace('fonts/OFL','type-ofl'))
  if(fs.existsSync(p)&&GlobalFonts.registerFromPath(p,font.label))installed.add(font.label)
 }
}
export function cropArt(w,h,img){
 const r=w/h*img.imgH/img.imgW
 const cw=Math.min(1,r),ch=Math.min(1,1/r)
 return [(1-cw)/2,(1-ch)/2,cw,ch]
}
export function compose(d,c,i,geo,img,root,layout){
 register(root)
 const P=Object.fromEntries(geo.panels.map(p=>[p.panelId,p]))
 const drawer=d.structure==='drawer'
 const wrap=drawer||['ste','rte'].includes(d.structure)
 const surfaces=faces(geo)
 const hero=surfaces[0]
 const reverse=surfaces.slice(1).find(p=>/back|rear|bottom/.test(p.panelId))||surfaces[1]
 const [left,face,right,back]=!wrap?[null,hero.panelId,null,reverse?.panelId]:drawer?['sleeve-side-left','sleeve-top','sleeve-side-right','sleeve-bottom']:['side-left','front','side-right','back']
 const [bg,ink,accent]=c.palette
 const layers=[],materials=[]
 const add=(p,u,v,l,extra={})=>layers.push({...l,placement:{panelId:p,u,v,...extra}})
 const rect=(p,u,v,w,h,color,name='色域')=>add(p,u,v,{kind:'shape',color,name:p+' / '+name,w:1,h:1},{widthRatio:w,heightRatio:h})
 const label=(p,u,v,text,scale,span,color,font='Noto Sans SC',weight=500)=>{
  if(!text)return
  if(!installed.has(font))throw Error('未安装标题字体：'+font)
  const {width,height}=P[p].local
  if(!font.startsWith('Noto'))weight=400
  context.font=weight+' 200px "'+font+'"'
  const units=Math.max(.3,context.measureText(text).width/200,[...text].reduce((a,x)=>a+(x.charCodeAt(0)>255?1:.52),0))
  const size=Math.min(height*scale,width*span/units)
  add(p,u,v,{kind:'text',name:p+' / '+text,content:text,font,weight,color,size:+size.toFixed(3)})
 }
 for(const p of wrap?Object.keys(P):surfaces.map(p=>p.panelId))rect(p,.5,.5,1,1,bg)
 if(!img){
  const [x,y,w,h]=[[.08,.53,.84,.40],[.08,.06,.84,.42],[.61,.12,.34,.76]][i]
  const valid=(c.marks||[]).filter(m=>Array.isArray(m)&&m.length===5&&m.every(Number.isFinite)&&m[2]>0&&m[3]>0)
  const marks=valid.length?valid:[[.5,.5,.92,.78,2],[.5,.5,.58,.86,1],[.5,.5,.21,1,0]]
  for(const [u,v,r,t,k] of marks){
   const a=Math.min(1,r),b=Math.min(1,t)
   rect(face,x+w*Math.max(a/2,Math.min(1-a/2,u)),y+h*Math.max(b/2,Math.min(1-b/2,v)),w*a,h*b,c.palette[k]||accent,'图形')
  }
 }else if(wrap){
 const [x,y]=P[left].bounds,[,,X,Y]=P[right].bounds
 const [w,h]=drawer?[Y-y,X-x]:[X-x,Y-y]
 const crop=cropArt(w,h,img)
 add(left,.5,.5,{kind:'image',name:'V5 / Continuous scene',w,h,crop,...img},{across:[face,right],angle:drawer?-90:0})
 }else{
  const {width:w,height:h}=hero.local
  add(face,.5,.5,{kind:'image',name:'V5 / Continuous scene',w,h,crop:cropArt(w,h,img),...img})
 }
 let brandId
 if(layout){
  brandId=layOut({d,c,l:normalized(layout),P,face,left,right,back,wrap,surfaces,rect,label,layers,installed,add,img,cropArt})
 }else{
 const [u,v,span,tall]=[[.5,.265,.86,.39],[.5,.735,1,.43],[.306,.49,.525,.76]][i]
 rect(face,u,v,span,tall,bg,'标题底色')
 if(i===2)rect(face,.072,.49,.012,tall,accent,'边线')
 else rect(face,u,v+tall*.20,.12,.009,accent,'分隔线')
 brandId=layers.length+1
 label(face,u,v-tall*.32,d.brand,.045,.69*span,ink,'Noto Sans SC',800)
 const words=d.product.split(' ')
 const titles=back&&i===2&&words.length>1?[words.slice(0,Math.ceil(words.length/2)).join(' '),words.slice(Math.ceil(words.length/2)).join(' ')]:[d.product]
 titles.forEach((text,k)=>label(face,u,v-.035*tall+(k-(titles.length-1)/2)*.145,text,i===2?.13:.118,span*.86,ink,c.font,700))
 label(face,u,v+tall*.33,d.notice,.032,span*.86,ink)
 if(wrap)for(const [p,text] of [[left,d.brand],[right,c.scene]]){
  rect(p,.5,.5,.82,.19,bg,'侧标')
  label(p,.5,.5,text,.052,.72,ink,c.font,600)
 }
 if(back){
 rect(back,.5,.5,1,1,ink)
 label(back,.5,.14,d.brand,.055,.78,bg,'Noto Sans SC',700)
 label(back,.5,.33,d.product,.098,.82,bg,c.font,700)
 rect(back,.5,.46,.21,.012,accent)
 d.back.forEach((s,n)=>label(back,.5,.54+.27*n/Math.max(d.back.length-1,1),s,.036,.82,bg))
 label(back,.5,.91,d.notice,.031,.83,bg)
 }else if(d.back.length){
  const y=i===1?.17:.84
  rect(face,.5,y,.82,.19,bg,'说明底色')
  d.back.forEach((s,n)=>label(face,.5,y+(n-(d.back.length-1)/2)*.039,s,.028,.76,ink))
 }
 if(!wrap){
  const rest=surfaces.filter(p=>p!==hero&&p!==reverse)
  rest.forEach((p,n)=>{
   const id=p.panelId
   if(Math.min(p.local.width,p.local.height)<10)return
   const dark=n%3===0
   if(dark)rect(id,.5,.5,1,1,ink,'侧面底色')
   label(id,.5,.46,n%2===0?d.brand:c.scene,.115,.68,dark?bg:ink,c.font,600)
   rect(id,.5,.66,.17,.013,accent,'分隔线')
  })
 }
 if(wrap)for(const p of Object.keys(P).filter(p=>![left,face,right,back].includes(p))){
  const dark=p==='drawer-front'||p==='drawer-back'||p==='top'
  if(dark)rect(p,.5,.5,1,1,ink)
  label(p,.5,.47,d.brand,.15,.68,dark?bg:ink,c.font,600)
  rect(p,.5,.68,.15,.016,accent)
 }
 }
 if(['uv','foil','silver'].includes(c.finish))materials.push({category:c.finish,target:{scope:'layers',layerIds:[brandId]},mode:'overlay',parameters:{}})
 const box=dimensions(template(d.structure),d.mm)
 return {action:'create',name:d.brand+' · '+d.product+' / '+'ABC'[i]+' '+c.name,tpl:d.structure,box,layers,materials}
}
