import * as T from 'three'
import {Folder,makePieces} from './app/src/render3d/fold.js'
import {createDesign,geometryOf} from './app/src/agent/design.js'
import {manufacturingMaterialOf} from './app/src/manufacturing/materialProfile.js'
export function auditUV(doc){
 const {tpl}=doc.box
 const g=geometryOf(doc),{L,W,H,glue,parameterValues}=doc.box,t=manufacturingMaterialOf(doc.box).t
 const f=new Folder(T,g.sbb),pieces=makePieces(tpl,L,W,H,t,glue,parameterValues,g)
 f._dims={L,W,H,t}
 const face=new T.MeshBasicMaterial(),root=f.build(pieces,t,face,new T.MeshBasicMaterial())
 f.applyFold(pieces,100,0)
 root.updateMatrixWorld(true)
 const panels={},edges=new Map(),seams=[],rolls=[]
 let mesh=0,shared=0
 const key=a=>a.toArray().map(x=>Math.round(x*100)).join(',')
 const sw=g.sbb[2]-g.sbb[0],sh=g.sbb[3]-g.sbb[1]
 root.traverse(o=>{
  if(!o.isMesh)return
  const geo=o.geometry,{uv,position:p,normal:n}=geo.attributes
  if(!uv||!p)return
  const id=o.userData.panel?.panelId||o.parent.userData.panel?.panelId||'part-'+(++mesh)
  if(o.userData.roundTubePart?.shape==='shell'){
   const wrap=o.userData.roundTubePart
   const count=p.count/8
   rolls.push({id,readable:uv.getX(0)>uv.getX(count-1)&&uv.getY(count)>uv.getY(0),gap:wrap.arcFraction?null:new T.Vector3().fromBufferAttribute(p,0).distanceTo(new T.Vector3().fromBufferAttribute(p,count-1))})
  }
  const a=new T.Vector3(),b=a.clone(),c=a.clone(),normal=a.clone()
  const ix=i=>geo.index?geo.index.getX(i):i
  for(const group of geo.groups.length?geo.groups:[{start:0,count:geo.index?.count||p.count,materialIndex:0}]){
   if((Array.isArray(o.material)?o.material[group.materialIndex]:o.material)!==face)continue
   for(let k=group.start;k<group.start+group.count;k+=3){
    const u=ix(k),v=ix(k+1),w=ix(k+2)
    const det=(uv.getX(v)-uv.getX(u))*(uv.getY(w)-uv.getY(u))-(uv.getY(v)-uv.getY(u))*(uv.getX(w)-uv.getX(u))
    if(Math.abs(det)<1e-12)continue
    a.fromBufferAttribute(p,u);b.fromBufferAttribute(p,v).sub(a);c.fromBufferAttribute(p,w).sub(a)
    if(!o.userData.roundTubePart&&k-group.start<9000){
     for(const [i,j] of [[u,v],[v,w],[w,u]]){
      const A=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld),B=new T.Vector3().fromBufferAttribute(p,j).applyMatrix4(o.matrixWorld)
      if(A.distanceTo(B)<1)continue
      const left=key(A),right=key(B),k2=left<right?left+'|'+right:right+'|'+left
      const pair=left<right?[i,j]:[j,i],coords=pair.map(m=>[uv.getX(m)*sw,uv.getY(m)*sh])
      const prior=edges.get(k2)
      if(!prior)edges.set(k2,{id,coords})
      else if(prior.id!==id){
       shared++
       const delta=coords.map(([x,y],q)=>Math.hypot(x-prior.coords[q][0],y-prior.coords[q][1]))
       if(Math.max(...delta)>.3&&seams.length<20)seams.push({faces:[prior.id,id],delta:delta.map(x=>+x.toFixed(2))})
      }
     }
    }
    const sign=n?b.cross(c).dot(normal.fromBufferAttribute(n,u)):1
    const row=panels[id]??={pos:0,neg:0,out:0}
    row[sign*det<0?'neg':'pos']+=Math.abs(det)
    if(!Number.isFinite(det)||[u,v,w].some(i=>[uv.getX(i),uv.getY(i)].some(x=>x<-.001||x>1.001)))row.out++
   }
  }
 })

 const reversed=Object.keys(panels).filter(id=>panels[id].neg>1e-5)
 const outside=Object.keys(panels).filter(id=>panels[id].out)
 return {tpl,panels,rolls,shared,seams,reversed,outside}
}

