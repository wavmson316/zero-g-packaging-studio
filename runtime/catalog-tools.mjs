import {catalog} from './app/src/agent/design.js'
import {BOX_CATALOG} from './app/src/catalog/boxCatalog.js'
const rowCache=new Map()
export function faces(geometry){
 const ps=geometry.panels.filter(p=>p.local?.width>0&&p.local?.height>0&&!['structural','glue'].includes(p.role))
 const list=ps.length?ps:geometry.panels.filter(p=>p.local?.width>0&&p.local?.height>0)
 const area=p=>p.local.width*p.local.height
 return list.slice().sort((a,b)=>Number(b.role==='hero')-Number(a.role==='hero')||area(b)-area(a))
}
export function template(id){
 if(rowCache.has(id))return rowCache.get(id)
 const e=BOX_CATALOG.find(b=>b.tplId===id)
 if(!e)throw Error('所选款式不在当前盒型库内。')
 const spec=catalog({tpl:id,box:{}})
 const dims=spec.parameters.dimensions.map(({key,label,minimum,maximum,meaning,step})=>({key,label,minimum,maximum,meaning,step,value:spec.box[key]}))
 const panels=faces(spec.geometry).map(p=>({id:p.panelId,label:p.label}))
 const result={id,code:spec.code,name:e.name,category:e.productClass,dims,panels}
 rowCache.set(id,result)
 return result
}
export const collection=()=>BOX_CATALOG.map(t=>template(t.tplId))
export const roster=()=>collection().map(t=>[t.id,t.name,t.dims.map(d=>d.key).join('')].join('|')).join('\n')
export function dimensions(t,mm){
 if(!Array.isArray(mm)||mm.length!==t.dims.length)throw Error(t.name+'需要 '+t.dims.length+' 项尺寸。')
 return Object.fromEntries(t.dims.map((d,i)=>{
  const n=mm[i]
  if(!Number.isFinite(n)||n<=0||n<d.minimum||n>d.maximum)throw Error(d.label+' 为 '+n+' mm，可用范围 '+d.minimum+'–'+d.maximum+' mm。请调整尺寸或更换盒型。')
  return [d.key,n]
 }))
}
export function inspectDimensions(d){
 const t=template(d.structure)
 const box=dimensions(t,d.mm)
 const result=catalog({tpl:t.id,box})
 for(const [k,n] of Object.entries(box))if(Math.abs(result.box[k]-n)>.001)throw Error(t.name+' 的结构约束改变了 '+k+'。请重新核对。')
 if(!faces(result.geometry).length)throw Error('没有可排版的面板。')
 return result.geometry
}
export function dimensionText(d){
 const t=template(d.structure)
 return t.name+' · '+t.dims.map((spec,i)=>spec.label+' '+d.mm[i]+' mm').join(' / ')
}
export function parseSizes(text){
 const v=String(text).normalize('NFKC').toLowerCase()
 const match=v.match(/(\d+(?:\.\d+)?)\s*(mm|cm|毫米|厘米)?\s*[×x*✕]\s*(\d+(?:\.\d+)?)\s*(mm|cm|毫米|厘米)?(?:\s*[×x*✕]\s*(\d+(?:\.\d+)?)\s*(mm|cm|毫米|厘米)?)?/)
 if(!match)return null
 const shared=match[6]||match[4]||match[2]
 if(!shared)return null
 return {source:match[0],values:[1,3,5].filter(i=>match[i]).map(i=>Number((Number(match[i])*(/cm|厘米/.test(match[i+1]||shared)?10:1)).toFixed(4)))}
}
export function setupBrief(d,prompt){
 const t=template(d.structure)
 const raw=parseSizes(prompt)
 const proposed=Array.isArray(d.mm)?d.mm:[]
 const values=t.dims.map((dim,i)=>Number(proposed[i])||dim.value)
 if(raw){
  d.sourceSize=raw
  if(!/(成品|商品|实物|产品|内装物|物品)尺寸/.test(prompt)){
   raw.values.forEach((n,i)=>{if(i<values.length)values[i]=n})
   if(raw.values.length!==t.dims.length){
    d.requirements['假设与待核']+=' 原始输入 '+raw.source+'，模板需要 '+t.dims.length+' 个尺寸。未指定项为暂定值，确认前请核对各轴与单位。'
   }
  }
 }
 d.mm=values
 d.requirements['包装形式']=dimensionText(d)
}
export function artworkRatio(d,geo){
 const [L,W,H]=d.mm
 if(d.structure==='drawer')return L+':'+(W+2*H)
 if(['rte','ste'].includes(d.structure))return (L+2*W)+':'+H
 const {width,height}=faces(geo)[0].local
 return width.toFixed(2)+':'+height.toFixed(2)
}
