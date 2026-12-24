import React,{useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {IconPhoto,IconUpload,IconSparkles,IconX,IconSearch,IconCut,IconArrowsMaximize,IconGripVertical,IconArrowLeft,IconBox,IconPlus,IconCheck,IconPhotoPlus} from '@tabler/icons-react'
import {store,useStore} from '../state/store.js'
import {geomOf} from '../dieline/geom.js'
import {bboxOfPts} from '../design/panelSpace.js'
import {facesOf,mediaRequest,mediaUrl,titleOf,startMediaDrag,stopMediaDrag,insertMedia} from './mediaPlacement.js'
import './MediaCenter.css'

const defaults=['产品','插画','标志','纹理','背景','AI 插画','未分类']
function FaceMap({faces,active,select}){
 const [x,y,X,Y]=bboxOfPts(faces.flatMap(p=>p.pts))
 const scale=Math.max(X-x,Y-y)/250
 return <div className="mc-map">
  <svg aria-label="选择包装盒面" viewBox={[x-3*scale,y-3*scale,X-x+6*scale,Y-y+6*scale].join(' ')}>
   {faces.map(p=>{
    const [l,t,r,b]=bboxOfPts(p.pts)
    return <g role="button" aria-label={p.caption} aria-pressed={p.panelId===active} key={p.panelId} tabIndex={0} onClick={()=>select(p.panelId)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(p.panelId)}}}>
     <title>{p.caption}</title><polygon points={p.pts.map(pt=>pt.join(',')).join(' ')} vectorEffect="non-scaling-stroke"/>
     {r-l>scale*30&&b-t>scale*15&&<text x={(l+r)/2} y={(t+b)/2} textAnchor="middle" dominantBaseline="central" fontSize={Math.min(scale*17,(r-l)*.86/p.caption.length,(b-t)*.5)}>{p.caption}</text>}
    </g>
   })}
  </svg>
  <select value={active} onChange={e=>select(e.target.value)} aria-label="放置盒面">{faces.map(p=><option key={p.panelId} value={p.panelId}>{p.caption}</option>)}</select>
 </div>
}
function Pane({onClose,initial,back}){
 const s=useStore(),host=useRef(null),input=useRef(null)
 const project=!!(s.projectId&&document.querySelector('.workspace-header'))
 const faces=project?facesOf(geomOf(s,store.mat().t)):[]
 const [face,setFace]=useState(s.picked?.panelId),[items,setItems]=useState([]),[sel,setSel]=useState(null)
 const [filter,setFilter]=useState(''),[word,setWord]=useState(''),[prompt,setPrompt]=useState(initial||'')
 const [ai,setAI]=useState(initial!=null),[transparent,setTransparent]=useState(false),[busy,setBusy]=useState(''),[msg,setMsg]=useState(''),[large,setLarge]=useState(false)
 const [name,setName]=useState(''),[tag,setTag]=useState(''),[editing,setEditing]=useState(false)
 const active=faces.find(p=>p.panelId===face)||faces.find(p=>p.role==='hero')||faces[0]
 const category=m=>m.category||'未分类'
 const categories=[...new Set([...defaults,...items.map(category)])]
 const matches=items.filter(m=>(!filter||category(m)===filter)&&[titleOf(m),m.prompt,m.category].join(' ').toLowerCase().includes(word.toLowerCase().trim()))
 const item=matches.find(m=>m.id===sel)||matches[0]
 const tooLarge=f=>item&&item.width*item.height*f*f>48000000
 const loadId=useRef(0)
 const load=async()=>{const id=++loadId.current,r=await mediaRequest();if(id===loadId.current)setItems(r.items)}
 useEffect(()=>{
  load().catch(e=>setMsg(e.message))
  const keepVisible=()=>{
   const el=host.current
   if(!el)return
   const r=el.getBoundingClientRect()
   if(r.right>innerWidth)el.style.left=Math.max(0,innerWidth-r.width-3)+'px'
   if(r.bottom>innerHeight)el.style.top=Math.max(0,innerHeight-r.height-3)+'px'
  }
  const observer=new ResizeObserver(keepVisible)
  observer.observe(host.current)
  window.addEventListener('resize',keepVisible)
  const placed=e=>{if(e.detail.ok)onClose(e.detail.message);else setMsg(e.detail.message)}
  window.addEventListener('zg-placement',placed)
  window.addEventListener('dragend',stopMediaDrag)
  return ()=>{observer.disconnect();window.removeEventListener("resize",keepVisible);stopMediaDrag();window.removeEventListener('zg-placement',placed);window.removeEventListener('dragend',stopMediaDrag)}
 },[])
 useEffect(()=>{setEditing(false);setLarge(false)},[item?.id])
 const action=async(label,fn)=>{
  if(busy)return
  setBusy(label);setMsg('')
  try{
   const next=await fn()
   await load()
   if(next){setSel(next.id);setWord('');setFilter('');setEditing(false);setAI(false)}
   setMsg(label+'完成')
  }catch(e){setMsg(e.message);await load().catch(()=>{})}
  finally{setBusy('')}
 }
 const upload=files=>{
  if(!files.length)return
  action('导入',async()=>{
   let last
   for(const f of files){
    if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>50*1024*1024)throw Error('请选择 50 MB 以内的 PNG、JPG 或 WebP。')
    last=(await mediaRequest({op:'upload',name:f.name.replace(/\.[^.]+$/,''),category:filter||'未分类'},f)).item
   }
   return last
  })
 }
 const generate=()=>action('生成插画',async()=>{
  const response=await fetch('/api/studio-assistant',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'materials',op:'generate',prompt:prompt.trim(),transparent})})
  const data=JSON.parse((await response.text()).trim().split('\n').at(-1))
  if(data.error||!data.materials?.id)throw Error(data.error||'生成失败，请检查生图模型设置。')
  setPrompt('')
  return data.materials
 })
 const process=(op,factor)=>action(op==='cut'?'抠图':'放大',async()=> (await mediaRequest({op,id:item.id,factor})).item)
 const move=e=>{
  if(e.button!==0||e.target.closest('button'))return
  const node=host.current,r=node.getBoundingClientRect(),dx=e.clientX-r.left,dy=e.clientY-r.top
  const h=e.currentTarget
  h.setPointerCapture(e.pointerId)
  h.onpointermove=ev=>{
   node.style.left=Math.max(0,Math.min(innerWidth-r.width,ev.clientX-dx))+'px'
   node.style.top=Math.max(0,Math.min(innerHeight-r.height,ev.clientY-dy))+'px'
  }
  h.onlostpointercapture=()=>{h.onpointermove=null}
 }
 const drag=item=>({draggable:project&&!busy,onDragStart:e=>startMediaDrag(e,item),onDragEnd:stopMediaDrag})
 return <section className="mc" ref={host} role="dialog" aria-label="设计素材中心"
  onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'){if(large)setLarge(false);else onClose()}}}
  onDragOver={e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()}}
  onDrop={e=>{if(e.dataTransfer.files.length){e.preventDefault();upload([...e.dataTransfer.files])}}}>
  <header onPointerDown={move}><IconGripVertical size={17}/><IconPhoto size={21}/><strong>设计素材中心</strong>
    <div className="mc-tools">
     <input ref={input} hidden type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={e=>{upload([...e.target.files]);e.target.value=''}}/>
     <button disabled={!!busy} onClick={()=>input.current.click()}><IconUpload/>本地上传</button>
     <button className="mc-primary" onClick={()=>setAI(!ai)} aria-pressed={ai}><IconSparkles/>AI 生图</button>
     {back&&<button title="返回对话" aria-label="返回对话" onClick={()=>{onClose();window.openStudioAI()}}><IconArrowLeft/></button>}
     <button aria-label="关闭素材中心" onClick={()=>onClose()}><IconX/></button>
    </div>
  </header>
  <div className="mc-body">
   <div className="mc-shelf">
    {ai&&<div className="mc-generate"><textarea autoFocus maxLength="3000" placeholder="描述主体、构图和画风，例如水彩风格的蓝莓枝叶" value={prompt} onChange={e=>setPrompt(e.target.value)}/>
     <div><label><input type="checkbox" checked={transparent} onChange={e=>setTransparent(e.target.checked)}/>去除纯色背景</label><small>生图服务可能计费</small><button className="mc-primary" onClick={generate} disabled={!prompt.trim()||!!busy}>生成素材</button></div></div>}
    <label className="mc-search"><IconSearch size={16}/><input aria-label="搜索素材" placeholder="搜索名称、分类或提示词" value={word} onChange={e=>setWord(e.target.value)}/></label>
    <nav>{['',...categories.filter(c=>items.some(m=>category(m)===c))].map(c=><button key={c} aria-pressed={filter===c} onClick={()=>setFilter(c)}>{c||'全部'} <small>{c?items.filter(m=>category(m)===c).length:items.length}</small></button>)}</nav>
    {matches.length?<div className="mc-grid">{matches.map(m=><button key={m.id} title={titleOf(m)} {...drag(m)} aria-pressed={m.id===item?.id} onClick={()=>setSel(m.id)} onDoubleClick={()=>setLarge(true)}>
      <img draggable={false} loading="lazy" src={mediaUrl({op:'thumb',id:m.id})} alt=""/><span>{titleOf(m)}</span><small>{category(m)} · {m.width} × {m.height}</small>
    </button>)}</div>:<div className="mc-empty"><IconPhotoPlus size={44}/><b>{items.length?'没有匹配的素材':'把图片拖到这里'}</b><span>{items.length?'试试其他名称或分类':'支持批量导入 JPG、PNG、WebP'}</span><button onClick={()=>{if(items.length){setWord('');setFilter('')}else input.current.click()}}>{items.length?'显示全部':'选择本地图片'}</button></div>}
   </div>
   <aside>
    {item?<><button className="mc-preview" title="点击放大预览，拖动放入盒面" {...drag(item)} onClick={()=>setLarge(true)}><img draggable={false} src={mediaUrl({id:item.id})} alt={titleOf(item)}/><IconArrowsMaximize/></button>
     <div className="mc-title"><b title={titleOf(item)}>{titleOf(item)}</b><button onClick={()=>{setName(titleOf(item));setTag(category(item));setEditing(!editing)}}>编辑分类</button></div>
     {editing&&<div className="mc-edit"><input aria-label="素材名称" maxLength="80" value={name} onChange={e=>setName(e.target.value)}/><input list="mc-categories" aria-label="分类" placeholder="输入自定义分类" value={tag} maxLength="24" onChange={e=>setTag(e.target.value)}/><datalist id="mc-categories">{categories.map(c=><option key={c}>{c}</option>)}</datalist><button disabled={!!busy||!name.trim()} onClick={()=>action('修改',async()=> (await mediaRequest({op:'label',id:item.id,name,category:tag})).item)}><IconCheck/>保存</button></div>}
     <small>{category(item)}　{item.width} × {item.height} px</small>
     <div className="mc-ops"><button disabled={!!busy} title="移除边缘相连的纯色背景，另存副本" onClick={()=>process('cut')}><IconCut/>抠图</button>
      {[2,4].map(f=><button key={f} title={tooLarge(f)?'放大后超过 4800 万像素':'高质量插值放大并锐化，另存副本'} disabled={!!busy||tooLarge(f)} onClick={()=>process('scale',f)}>{f}× 放大</button>)}</div>
     {tooLarge(4)&&<small>已停用超过 4800 万像素的倍率</small>}
    </>:<div className="mc-placeholder"><IconPhoto size={44}/><span>选择素材预览</span></div>}
    <div className="mc-face"><IconBox size={17}/>放置盒面</div>
    {active?<FaceMap faces={faces} active={active.panelId} select={setFace}/>:<p>打开项目后可选择盒面。</p>}
    <button className="mc-primary mc-place" disabled={!active||!item||!!busy} onClick={async()=>{setBusy('放置');try{await insertMedia(item,active.panelId)}finally{setBusy('')}}}><IconPlus/>放入{active?.caption||'工程'}</button>
   </aside>
  </div>
  <footer role="status">{busy?busy+'中…':msg||'从素材卡片拖到展开图或 3D 盒面。抠图和放大均保留原图。'}</footer>
  {large&&item&&<div className="mc-large" onClick={()=>setLarge(false)}><img src={mediaUrl({id:item.id})} alt={titleOf(item)}/><button aria-label="退出大图预览"><IconX/></button></div>}
 </section>
}

export function MediaCenter(){
 const [open,setOpen]=useState(null),[notice,setNotice]=useState('')
 useEffect(()=>{
  const show=e=>setOpen(e.detail||{})
  window.addEventListener('zg-media',show)
  return ()=>window.removeEventListener('zg-media',show)
 },[])
 useEffect(()=>{if(notice){const t=setTimeout(()=>setNotice(''),3200);return ()=>clearTimeout(t)}},[notice])
 return createPortal(<>{open&&<Pane initial={open.prompt} back={open.back} onClose={msg=>{setOpen(null);setNotice(msg||'')}}/>}{notice&&<div role="status" className="mc-toast">{notice}</div>}</>,document.body)
}
