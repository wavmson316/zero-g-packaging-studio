import './cycles.css';
import React,{useState,useEffect,useRef} from 'react';
import {photograph} from '../render3d/studioShot.js';

export function CyclesButton({engineRef,disabled,automatic,onSave,artwork,scene,fold}) {
  const active=useRef(null);
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[image,setImage]=useState('');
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
      setNotice(controller.signal.aborted?'已停止':e.message);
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
    <button className="button" disabled={!busy&&disabled} onClick={()=>busy?active.current.abort():shoot()}
      title="在本机 Blender 拍摄当前静止画面，离开页面将停止渲染。">{busy?'渲染中 · 停止':'Cycles 拍摄'}</button>
    {window.zgAccount&&<a href="/devices" target="_blank" rel="noopener">配置本机 Blender</a>}
    {notice && <small role="status">{notice}</small>}
    {image&&<a href={image} download="box3d-studio.png"><img src={image} alt="下载上次拍摄的 Cycles 成图"/></a>}
  </div>;
}
