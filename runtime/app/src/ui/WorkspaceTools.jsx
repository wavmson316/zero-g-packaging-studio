import {t} from './language.js';
import React, {useEffect, useRef, useState} from 'react';
import {IconMoon, IconSun} from '@tabler/icons-react';

export function ThemeSwitch() {
  const [dark, setDark] = useState(()=>{
    try { return localStorage.getItem('box3d.theme')!=='light'; } catch { return false; }
  });
  useEffect(()=>{document.documentElement.dataset.theme=dark?'dark':'light';},[dark]);
  const label=dark?t('切换浅色界面','Light theme'):t('切换深色界面','Dark theme');
  return <button className="icon-button theme-switch" aria-label={label} title={label} onClick={()=>{
    setDark(!dark);
    try { localStorage.setItem('box3d.theme',dark?'light':'dark'); } catch { /* only this page */ }
  }}>{dark?<IconSun size={18}/>:<IconMoon size={18}/>}</button>;
}

const panelNames = {structure:['尺寸','规格'],design:['图层','属性'],three:['材质','折叠与观察']};
const enPanelNames = {structure:['dimensions','specs'],design:['layers','properties'],three:['materials','fold controls']};
export function PanelSwitch({view,panel,setPanel}) {
  const trigger=useRef(null), labels=t(panelNames,enPanelNames)[view==='material'?'three':view];
  useEffect(()=>{
    if(!panel || !labels) return;
    const key=e=>{
      if(e.key!=='Escape'||e.defaultPrevented||e.isComposing||document.querySelector('dialog[open], [aria-modal=true]')) return;
      e.preventDefault();
      setPanel('');
      trigger.current?.focus();
    };
    // Draft fields get the first Escape. Collapse before the window's editor shortcuts run.
    document.addEventListener('keydown',key);
    return ()=>document.removeEventListener('keydown',key);
  },[labels,panel,setPanel]);
  if(!labels)return null;
  return <div className="panel-switch" role="group" aria-label={t('编辑侧栏','Editor panels')}>
    {labels.map((label,i)=>{
      const side=i?'right':'left';
      return <button key={side} className="button" aria-expanded={side===panel}
        onClick={e=>{trigger.current=e.currentTarget;setPanel(side===panel?'':side)}}>{panel===side?t('收起','Hide '):t('打开','Open ')}{label}</button>;
    })}
  </div>;
}

const railSides = ['left','right']
function readRailWidths(key) {
  try {
    const stored = JSON.parse(localStorage.getItem(key))
    return railSides.map((_,i)=>Number.isFinite(stored?.[i]) ? stored[i] : null)
  } catch { return [null,null] }
}

export function RailHandles({view,panel}) {
  const mode = view==='material' ? 'three' : view
  return panelNames[mode] ? <RailPair key={mode} mode={mode} panel={panel}/> : null
}

function RailPair({mode,panel}) {
  const key = 'box3d.railWidths.v1.'+mode
  const handles = useRef([])
  React.useLayoutEffect(()=>{
    const host = handles.current[0].parentElement
    const saved = readRailWidths(key)
    const grip = handles.current.slice()
    const min = 268
    let sizes, limits, active, drag
    const clamp = (x,max)=>Math.max(min, Math.min(max,Math.round(x)))
    function layout(){
      const width = host.clientWidth
      const single = matchMedia('(max-width:1100px)').matches
      const phone = matchMedia('(max-width:700px)').matches
      active = railSides.map(side=>!phone && (!single || panel===side))
      const defaults = single ? [340,340] : [
        Math.max(288, Math.min(376,width*.235)),
        Math.max(280, Math.min(360,width*.22))
      ]
      const budget = width - (single ? 340 : 460)
      const max = single ? budget : Math.min(width*.5,budget-min)
      sizes = defaults.map((d,i)=>clamp(saved[i]??d,Math.floor(max)))
      // Smaller windows borrow space without overwriting the preferred widths.
      if(!single && sizes[0]+sizes[1]>budget){
        const scale = (budget-2*min)/(sizes[0]+sizes[1]-2*min)
        sizes[0] = min+Math.round((sizes[0]-min)*scale)
        sizes[1] = budget-sizes[0]
      }
      limits = sizes.map((_,i)=>Math.floor(single ? max : Math.min(max,budget-sizes[1-i])))
      paint()
    }
    function paint(){
      grip.forEach((el,i)=>{
        el.hidden = !active[i]
        host.style.setProperty('--rail-'+railSides[i],sizes[i]+'px')
        el.setAttribute('aria-valuemin',min)
        el.setAttribute('aria-valuemax',limits[i])
        el.setAttribute('aria-valuenow',sizes[i])
        el.setAttribute('aria-valuetext',sizes[i]+' px')
        el.dataset.size=sizes[i]+' px'
      })
    }
    function commit(i,value){
      // A deliberate resize in a constrained window must not move the other edge on release.
      if(value!==null && active.every(Boolean) && saved[1-i] > sizes[1-i]) saved[1-i]=sizes[1-i]
      saved[i]=value
      try { localStorage.setItem(key,JSON.stringify(saved)) } catch { /* session only */ }
      layout()
    }
    function start(e){
      if(e.button!==0 || drag || !e.isPrimary) return
      const el=e.currentTarget, i=grip.indexOf(el)
      el.setPointerCapture(e.pointerId)
      drag={i,x:e.clientX,width:sizes[i],id:e.pointerId}
      el.dataset.dragging='true'
    }
    function move(e){
      if(drag?.id!==e.pointerId)return
      const {i,width,x}=drag
      sizes[i]=clamp(width+(i?-1:1)*(e.clientX-x),limits[i])
      paint()
    }
    function finish(e){
      if(!drag || (e.pointerId!=null && e.pointerId!==drag.id))return
      const {i,width,id}=drag
      drag=null
      const el=grip[i]
      delete el.dataset.dragging
      if(el.hasPointerCapture(id))el.releasePointerCapture(id)
      if(e.type==='pointerup' && sizes[i]!==width)commit(i,sizes[i])
      else layout()
    }
    function keyboard(e){
      const i=grip.indexOf(e.currentTarget)
      const step=(e.shiftKey?32:8)*(i?-1:1)
      const values={ArrowLeft:sizes[i]-step,ArrowRight:sizes[i]+step,Home:min,End:limits[i],Enter:null}
      if(!Object.hasOwn(values,e.key) && e.key!=='Escape')return
      e.preventDefault()
      e.stopPropagation()
      if(e.key==='Escape')return finish(e)
      if(!drag)commit(i,values[e.key]===null?null:clamp(values[e.key],limits[i]))
    }
    const events={pointerdown:start,pointermove:move,pointerup:finish,pointercancel:finish,lostpointercapture:finish,
      dblclick:e=>commit(grip.indexOf(e.currentTarget),null),keydown:keyboard}
    grip.forEach(el=>Object.entries(events).forEach(([name,fn])=>el.addEventListener(name,fn)))
    layout()
    const observer=new ResizeObserver(()=>{if(!drag)layout()})
    observer.observe(host)
    return ()=>{
      observer.disconnect()
      grip.forEach((el,i)=>{
        Object.entries(events).forEach(([name,fn])=>el.removeEventListener(name,fn))
        host.style.removeProperty('--rail-'+railSides[i])
        delete el.dataset.dragging
      })
    }
  },[key,panel])
  return railSides.map((side,i)=><span key={side} ref={el=>{handles.current[i]=el}}
    className={'rail-handle rail-'+side} role="separator" tabIndex={0} aria-orientation="vertical"
    aria-label={t(panelNames[mode][i]+'面板宽度',enPanelNames[mode][i]+' panel width')}
    title={t('拖动调整宽度 · 双击恢复默认 · 方向键微调','Drag to resize · Double-click to reset · Arrow keys to adjust')}/>)
}
import {IconFolderOpen as StudioFolder, IconRefresh as StudioRefresh, IconPlugConnected as StudioPlug, IconSparkles as StudioSparkles} from '@tabler/icons-react'
export function StudioTools({home=false}){
 if(!window.studioDesktop)return null
 return <div className="desktop-actions">
  <button type="button" onClick={()=>window.studioBridge?window.openDesignMedia():window.studioDesktop('directory')}><StudioFolder size={17}/>{window.studioBridge?t('素材中心','Assets'):t('工程目录','Folder')}</button>
  <button type="button" onClick={()=>window.studioBridge?window.dispatchEvent(new Event('focus')):window.studioDesktop('refresh')}><StudioRefresh size={16}/>{t('刷新','Reload')}</button>
  <button type="button" title="MCP · Blender Cycles" onClick={()=>window.studioDesktop('mcp')}><StudioPlug size={17}/>{window.zgAccount?t('本机连接','Local devices'):t('外部 MCP','MCP')}</button>
  {!home&&<button type="button" className="studio-direct" onClick={()=>window.openStudioAI()}><StudioSparkles size={17}/>{t('AI 设计','AI design')}</button>}
 </div>
}
