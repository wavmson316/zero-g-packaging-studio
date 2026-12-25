import './cycles.css';
import React,{useState,useEffect,useRef} from 'react';
import {photograph} from '../render3d/studioShot.js';
import {blenderTarget,openInBlender,renderDevice,RenderDeviceError} from '../render3d/renderDevice.js';

export function CyclesButton({engineRef,editable=false,disabled,automatic,onSave,artwork,scene,fold}) {
  const active=useRef(null);
  const [connection,setConnection]=useState('');
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[image,setImage]=useState('');
  useEffect(()=>{
    if(!window.zgAccount)return;
    let pending;
    async function refresh(){
      if(active.current||document.hidden)return;
      pending?.abort();
      const ctrl=new AbortController();
      pending=ctrl;
      try{
        const pc=await renderDevice(ctrl.signal);
        if(!ctrl.signal.aborted)setConnection('Blender 已连接 · '+pc.name);
      }catch(error){
        if(!ctrl.signal.aborted)setConnection(error.message);
      }
    }
    refresh();
    window.addEventListener('focus',refresh);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{
      pending?.abort();
      window.removeEventListener('focus',refresh);
      document.removeEventListener('visibilitychange',refresh);
    }
  },[]);
  const [opening,setOpening]=useState(false);
  async function openBox(){
    if(active.current)return;
    const ctrl=active.current=new AbortController();
    setBusy(true);setOpening(true);setNotice('');
    try{
      const device=await blenderTarget(ctrl.signal);
      const engine=engineRef.current;
      await engine.settleTextures?.();
      ctrl.signal.throwIfAborted();
      const {generateBoxGLB}=await import('../render3d/gltfExport.js');
      const {buffer,hasAnimation}=await generateBoxGLB(engine,{meters:true,animation:true});
      ctrl.signal.throwIfAborted();
      const result=await openInBlender(device,buffer,ctrl.signal);
      const animated=result.animation?.available;
      setNotice(animated?'工程已打开。空格播放折叠，F12 渲染，Tab 编辑网格。':hasAnimation?'工程已打开，但未读取到动画。':'此盒型为静态模型，已打开可编辑工程。');
    }catch(e){
      if(e instanceof RenderDeviceError)setConnection(e.message);
      else setNotice(ctrl.signal.aborted?'已停止':e.message);
    }finally{
      setBusy(false);setOpening(false);active.current=null;
    }
  }
  async function shoot() {
    if(active.current)return;
    const controller=active.current=new AbortController();
    setBusy(true);setNotice('');
    try {
      const {image,projectionError,saved}=await photograph(engineRef.current,controller.signal);
      controller.signal.throwIfAborted();
      if(onSave)await onSave(image);
      else setImage(URL.createObjectURL(image));
      setNotice(window.zgAccount?(saved?'已保存到个人目录 Renders/，点击成图下载。':'NAS 未保存，请点击成图下载。'):'投影误差 '+projectionError.toFixed(3)+' px');
    } catch(e) {
      if(e instanceof RenderDeviceError)setConnection(e.message);
      else setNotice(controller.signal.aborted?'已停止':e.message);
    } finally {
      setBusy(false);active.current=null;
    }
  }
  useEffect(()=>{
    setImage('');setNotice('');
    if(automatic)shoot();
    return ()=>active.current?.abort();
  },[artwork,scene,fold]);
  useEffect(()=>()=>{if(image)URL.revokeObjectURL(image);},[image]);
  return <div className="cycles-shot">
    <button className="button" disabled={opening||(!busy&&disabled)} onClick={()=>busy?active.current.abort():shoot()}
      title="在本机 Blender 拍摄当前静止画面，离开页面将停止渲染。">{busy&&!opening?'渲染中 · 停止':'Cycles 拍摄'}</button>
    {editable&&window.zgAccount&&<button className="button" onClick={()=>opening?active.current?.abort():openBox()}
      disabled={!opening&&(disabled||busy)} title="带贴图和折叠动画，新建独立的 Blender 工程">
      {opening?'正在打开 · 停止':'在 Blender 中打开'}</button>}
    {window.zgAccount&&<a href="/devices" target="_blank" rel="noopener">配置本机 Blender</a>}
    {!busy && (notice||connection) && <small role="status">{notice||connection}</small>}
    {image&&<a href={image} download="box3d-studio.png"><img src={image} alt="下载上次拍摄的 Cycles 成图"/></a>}
  </div>;
}
