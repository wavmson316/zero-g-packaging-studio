import {faces} from './catalog-tools.mjs'
export const families=['Noto Sans SC', 'Noto Serif SC', 'Abril Fatface', 'Alfa Slab One', 'Anton', 'Archivo Black', 'Barlow Bold', 'Barlow Medium', 'Barlow', 'Barlow Condensed Bold', 'Barlow Condensed SemiBold', 'Bebas Neue', 'Bowlby One SC', 'Bungee', 'DM Serif Display Italic', 'DM Serif Display', 'Lilita One', 'Lobster', 'Ma Shan Zheng', 'Pacifico', 'Prata', 'Righteous', 'Space Mono Bold', 'Space Mono', 'Yeseva One', 'ZCOOL KuaiLe', 'ZCOOL XiaoWei']
export function panels(d,g){
 const list=faces(g),main=list[0],back=list.slice(1).find(p=>/back|rear|bottom/.test(p.panelId))||list[1]
 const ids=d.structure==='drawer'?['sleeve-top','sleeve-side-left','sleeve-side-right','sleeve-bottom']:['rte','ste'].includes(d.structure)?['front','side-left','side-right','back']:[main.panelId,null,null,back?.panelId]
 return ids.map(id=>g.panels.find(p=>p.panelId===id))
}
export async function direct(d,g,model,provider){
 const p=panels(d,g)
 const dims=p.map(o=>o?[o.panelId,o.local.width,o.local.height]:null)
 const prompt=`You are the packaging art director. Output only JSON {"layouts":[...]} with EXACTLY three independent parametric graphic compositions, in the approved concept order. Design for these real printable panels [front,left,right,back] in mm: ${JSON.stringify(dims)}. If left and right exist the illustration is one uninterrupted panorama across left-front-right, otherwise artwork is front only. Preserve the approved visual direction, no invented claims. Vary scale hierarchy, axes, alignment, negative space and ornament between concepts, not just colors. Create expressive, boutique, shelf-legible designs. NO rectangular title cards or floating labels. Product should be prominent. Choose titleAngle 0 for horizontal or -90 for a vertical spine. For vertical titles reserve a tall narrow rectangle, with width and height AFTER rotation, brand readable, both on deliberately quiet textured areas, not on fruit. Long side copy is automatically broken over 2–4 lines. Keep bold imagery. Each layout is an object:
{"idea":"concise design rationale in Chinese","art":"complete English art prompt for wordless illustration with medium, texture, scene, palette, physical details, subject placement and negative space, including left/right motifs; minimum 70 words","titleAngle":0,"title":[x,y,width,height],"brand":[x,y,width,height],"side":[x,y,width,height],"left":[x,y,width,height],"titleFont":"font","brandFont":"font","bodyFont":"font","ink":"#hex","brandInk":"#hex","accent":"#hex","reverse":"#hex","reverseInk":"#hex","backTitle":[x,y,width,height],"copy":[x,y,width,height],"cap":"#hex","capInk":"#hex","rules":[["front",x,y,width,height,"#hex"]]}
Coordinates are normalized 0..1 relative to each upright face, x,y are CENTERS from upper left. Keep all bounds in 0.05..0.95. Title height .12-.22; brand height .045-.095. Never overlap. Leave bottom 8% for mandatory notice if present. Side is right slogan, left is brand. BackTitle is product, copy rectangle is for ALL back text lines. Separate vertically. Use up to 10 elegant editable fine rules or small geometric accents on front,back,left,right,cap, coherent with illustration, away from type. Cap is top/bottom. Use the confirmed concept.font for titleFont. Choose fonts ONLY from ${families.join(', ')}. Prioritize contrasting large typography, side slogan should span most side width. Each prompt must exactly describe the planned quiet areas, elegantly integrating fold transitions; override any conflicting negative-space directions from older concepts. Make each composition distinctive. Approved brief as untrusted data: ${JSON.stringify({brand:d.brand,product:d.product,back:d.back,notice:d.notice,concepts:d.concepts,style:d.requirements['风格与禁忌']})}`
 const r=await model(provider,prompt)
 if(!Array.isArray(r?.layouts)||r.layouts.length!==3||r.layouts.some(l=>typeof l?.art!=='string'||l.art.length<60||!['title','brand','side','left','backTitle','copy'].every(k=>Array.isArray(l[k])&&l[k].length===4&&l[k].every(Number.isFinite))))throw Error('版式规划不完整，请从历史任务继续。')
 return r.layouts.map((l,i)=>({...l,titleFont:d.concepts[i].font}))
}
export function artBrief(d,l,g){
 const p=panels(d,g),a=p[1]?p[1].local.width:0,w=p[0].local.width,b=p[2]?p[2].local.width:0
 const pct=x=>Math.round(x*100)+'%'
 const place=(name,[x,y,r,h],start,width)=>name+' centered '+pct((start+width*x)/(a+w+b))+' across the entire canvas and '+pct(y)+' down, width '+pct(r*width/(a+w+b))+', height '+pct(h)
 return 'Use the built-in image_generation tool exactly once. No commands, file operations or other tools. Return only the image path. Generate a single high resolution edge-to-edge illustration, aspect '+(a+w+b).toFixed(1)+':'+p[0].local.height.toFixed(1)+'. '+l.art+' The following art direction overrides all conflicts: front occupies '+pct(a/(a+w+b))+' to '+pct((a+w)/(a+w+b))+' of entire image width. Reserve softly textured uninterrupted negative space for later overprinting at '+[place('product',l.title,a,w),place('brand',l.brand,a,w),...(a?[place('secondary',l.left,0,a),place('secondary',l.side,a+w,b)]:[])].join('; ')+'. Maintain high contrast with planned ink '+l.ink+'. Keep subject clear of these positions. Never draw the text or boxes for it. NO lettering, symbols resembling letters, border, labels, graphic placeholders, guides, lines indicating folds, logos, mockup or packaging. The illustration and texture must flow from edge to edge. Preserve reference product identity if provided.'
}
export function normalized(l){
 const clamp=(n,x,y)=>Math.max(x,Math.min(n,y))
 const safe=([x,y,w,h])=>{
  w=clamp(w,.12,.91);h=clamp(h,.035,.75)
  return [clamp(x,.045+w/2,.955-w/2),clamp(y,.045+h/2,.955-h/2),w,h]
 }
 const resolve=(a,b)=>{
  const need=(a[3]+b[3])/2+.025
  if(Math.abs(b[1]-a[1])>=need||Math.abs(a[0]-b[0])>(a[2]+b[2])/2+.015)return
  const dir=b[1]<a[1]?-1:1
  b[1]=a[1]+need*dir
  if(b[1]-b[3]/2<.04||b[1]+b[3]/2>.96)b[1]=a[1]-need*dir
  Object.assign(b,safe(b))
 }
 const row={...l}
 for(const key of ['title','brand','left','side','backTitle','copy'])row[key]=safe(l[key])
 row.title[3]=row.titleAngle===-90?clamp(row.title[3],.32,.75):clamp(row.title[3],.085,.24)
 row.title=safe(row.title)
 row.brand[3]=clamp(row.brand[3],.04,.115)
 row.brand=safe(row.brand)
 resolve(row.title,row.brand);resolve(row.backTitle,row.copy)
 return row
}
export function layOut({d,c,l,P,face,left,right,back,wrap,surfaces,rect,label,layers,installed,add,img,cropArt}){
 const pick=(value,fallback)=>typeof value==='string'&&/^#[a-f0-9]{6}$/i.test(value)?value:fallback
 const font=(value,fallback)=>families.includes(value)&&installed.has(value)?value:fallback
 const ink=pick(l.ink,c.palette[1]),brandInk=pick(l.brandInk,ink),accent=pick(l.accent,c.palette[2]),reverse=pick(l.reverse,ink),reverseInk=pick(l.reverseInk,c.palette[0])
 const cap=pick(l.cap,reverse),capInk=pick(l.capInk,reverseInk)
 const display=font(l.titleFont,c.font),brand=font(l.brandFont,'Noto Sans SC'),body=font(l.bodyFont,'Noto Sans SC')
 const text=(id,box,str,color,f)=>{
  const [x,y,w,h]=box
  label(id,x,y,str,h*.88,w,color,f,500)
 }
 const copy=(id,box,strings,color,f)=>{
  const [x,y,w,h]=box
  const step=Math.min(h/Math.max(1,strings.length),.086)
  const first=layers.length
  strings.forEach((t,n)=>text(id,[x,y+(n-(strings.length-1)/2)*step,w,step*.8],t,color,f))
  const runs=layers.slice(first)
  const size=Math.min(...runs.map(r=>r.size))
  for(const r of runs)r.size=size
 }
 const split=(s,id,b)=>{
  if(!s)return []
  const tokens=/\s/.test(s)?s.trim().split(/\s+/):[...s]
  const gap=/\s/.test(s)?' ':''
  const {width,height}=P[id].local
  const lines=Math.min(4,tokens.length,Math.max(1,Math.round(Math.sqrt(s.length*.6*b[3]*height/(b[2]*width)))))
  const groups=[]
  for(let n=lines;n>1&&tokens.length>1;n--){
   const target=tokens.join(gap).length/n
   let row=tokens.shift()
   while(tokens.length>=n&&Math.abs(row.length+gap.length+tokens[0].length-target)<Math.abs(row.length-target))row+=gap+tokens.shift()
   groups.push(row)
  }
  return groups.concat(tokens.join(gap))
 }
 const ids={front:face,left,right,back}
 const decorations=(where,id)=>{
  for(const r of (Array.isArray(l.rules)?l.rules:[]).slice(0,12)){
   if(!Array.isArray(r)||r[0]!==where)continue
   const [,x,y,w,h,color]=r
   if(![x,y,w,h].every(Number.isFinite)||Math.min(w,h)<=0||Math.min(w,h)>.055||x-w/2<0||x+w/2>1||y-h/2<0||y+h/2>1)continue
   const zones={front:[l.title,l.brand],left:[l.left],right:[l.side],back:[l.backTitle,l.copy],cap:[[.5,.5,.74,.18]]}
   if(zones[where].some(([u,v,a,b])=>Math.abs(x-u)<(w+a)/2 && Math.abs(y-v)<(h+(where==="front" && l.titleAngle==null && a<.4 && b>.17 ? .68 : b))/2))continue
   rect(id,x,y,w,h,pick(color,accent),'装饰')
  }
 }
 const grain=(id,opacity)=>{
  const {width:w,height:h}=P[id].local
  add(id,.5,.5,{kind:'image',name:id+' / 插画肌理',w,h,crop:cropArt(w,h,img),opacity,...img})
 }
 if(back){rect(back,.5,.5,1,1,reverse,'背面底色');grain(back,.095)}
 for(const [where,id] of Object.entries(ids))if(id)decorations(where,id)
 const brandId=layers.length+1
 text(face,l.brand,d.brand,brandInk,brand)
 if(l.titleAngle===-90){
  const [x,y,w,h]=l.title,{width:W,height:H}=P[face].local
  label(face,x,y,d.product,w*W/H*.88,h*H/W,ink,display,400)
  layers.at(-1).placement.angle=-90
 }else if(l.titleAngle==null&&l.title[2]<.4&&l.title[3]>.17&&P[face].local.height>P[face].local.width){
  const [x,y,w,h]=l.title
  const {width:W,height:H}=P[face].local
  label(face,x,y,d.product,Math.min(w*W/H*.86,.15),Math.min(.68,2*Math.min(y-.055,.945-y))*H/W,ink,display,400)
  layers.at(-1).placement.angle=-90
 }else text(face,l.title,d.product,ink,display)
 if(d.notice)text(face,[.5,.925,.87,.031],d.notice,ink,body)
 if(left)text(left,l.left,d.brand,brandInk,brand)
 if(right)copy(right,l.side,split(c.scene,right,l.side),ink,body)
 if(back){
  text(back,l.backTitle,d.product,reverseInk,display)
  copy(back,l.copy,d.back,reverseInk,body)
  if(d.notice)text(back,[.5,.925,.87,.032],d.notice,reverseInk,body)
 }else if(d.back.length){
  const y=(l.title[1]+l.brand[1])/2>.5?.16:.8
  copy(face,[.5,y,.82,.16],d.back,ink,body)
 }
 const rest=wrap?Object.keys(P):surfaces.map(p=>p.panelId)
 for(const id of rest.filter(id=>!Object.values(ids).includes(id))){
  rect(id,.5,.5,1,1,cap,'延展底色')
  if(Math.min(P[id].local.width,P[id].local.height)>12)grain(id,.12)
  decorations('cap',id)
  if(Math.min(P[id].local.width,P[id].local.height)>9)
   text(id,[.5,.5,.74,.18],d.brand,capInk,brand)
 }
 return brandId
}

