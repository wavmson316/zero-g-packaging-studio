import {blenderTarget,openInBlender} from '../render3d/renderDevice.js';
import {downloadGLB} from '../render3d/glbDownload.js';
// 本机正式工程入口：点击时固定正式工程快照，生成 GLB 后交给本机 Blender。
import React, { useEffect, useRef, useState } from 'react';
import { BoxPreview } from '../render3d/BoxPreview.jsx';
import { generateBoxGLB } from '../render3d/gltfExport.js';
import { btnSt } from './widgets.jsx';
import { LOCAL_BLENDER } from '../config/runtime.js';
const downloadOnly = !LOCAL_BLENDER;

function BlenderJob({ snapshot, onNotice, onDone }) {
  const engineRef = useRef(null);
  useEffect(() => {
    let cancelled = false;
    const controller=new AbortController();
    const run = async () => {
      try {
        const deadline = Date.now() + 30000;
        while (!engineRef.current?.ready || !engineRef.current?.baked || !engineRef.current?.boxRoot) {
          if (cancelled) return;
          if (engineRef.current?.previewError) throw engineRef.current.previewError;
          if (Date.now() > deadline) throw new Error('模型准备超时，请检查 3D 预览后重试。');
          await new Promise(resolve => setTimeout(resolve, 100));
        }
        if (cancelled) return;
        if(window.zgAccount && snapshot.render){
          onNotice('正在本机使用 Cycles 渲染成型图…')
          const {renderStudioFrame}=await import('../render3d/studioShot.js')
          const eng=engineRef.current
          await eng.studio.environmentReady
          await eng.settleTextures()
          const {image,saved}=await renderStudioFrame(eng,eng.camera,controller.signal)
          if(!cancelled)onDone({ok:true,image,text:saved?'已保存到个人目录 Renders/，点击图片下载。':'请点击成图下载。'})
          return
        }
        const { buffer, hasAnimation } = await generateBoxGLB(engineRef.current, { meters: true, animation: snapshot.animation, blenderStill: snapshot.render });
        if (cancelled) return;
        if (LOCAL_BLENDER && buffer.byteLength > 100 * 1024 * 1024) throw new Error('当前过程动画/模型超过本机 100 MB 交接上限。请改用成型或当前过程态；动画未导入。');
        if(snapshot.device){
          onNotice('正在本机 Blender 中打开可编辑工程…')
          const result=await openInBlender(snapshot.device,buffer,controller.signal)
          if(!cancelled)onDone({ok:true,text:result.animation?.available?'已打开工程。空格播放，F12 渲染，Tab 编辑网格。':hasAnimation?'模型已打开，未识别到动画。':'静态工程已打开，可编辑网格和材质。'})
          return
        }
        if(downloadOnly||snapshot.download){
          downloadGLB(buffer,`openbox3d-${snapshot.animation?'animation':'model'}.glb`);
          onDone({ok:true,text:'已发起 GLB 下载，保存后可在本机 Blender 中打开。'});
          return;
        }
        if(snapshot.render){
          onNotice('正在本机使用 Cycles 渲染成型图，离开交付页会取消任务…');
          const response=await fetch('/api/blender/render',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:buffer,signal:controller.signal});
          if(!response.ok)throw new Error((await response.json()).error || 'Cycles 渲染失败');
          const image=await response.blob();
          if(!cancelled)onDone({ok:true,image,text:'成型图已完成，点击图片下载 PNG。'});
          return;
        }
        onNotice('正在启动 Blender 并导入模型…');
        const response = await fetch('/api/blender/open', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: buffer });
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error(result.error || 'Blender 导入失败');
        if (hasAnimation && !result.animation?.available) throw new Error('模型已打开，但 Blender 未读取到过程动画，请重试。');
        if (!cancelled) onDone({ ok: true, text: result.animation?.available ? '已导入过程动画：在 Blender 视口按空格播放，拖动底部时间轴查看任意过程态。' : snapshot.animation ? '当前结构没有折叠或装配动画，已在 Blender 中打开静态模型。' : '已在 Blender 中打开，可直接查看模型并另存工程。' });
      } catch (error) {
        if (!cancelled) onDone({ ok: false, text: error.message || String(error) });
      }
    };
    run();
    return () => { cancelled = true;controller.abort(); };
  }, []);
  return <div style={{ height: 220, position: 'relative', marginTop: 10, borderRadius: 6, overflow: 'hidden' }}>
    <BoxPreview s={snapshot.s} m={snapshot.m} engineRef={engineRef} shadowSamples={1} />
  </div>;
}

export function BlenderOutput({ s, m }) {
  const [pose, setPose] = useState('animation');
  const [snapshot, setSnapshot] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [failed, setFailed] = useState(false);
  const alive = useRef(true), pending = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const [image,setImage]=useState(null);
  useEffect(()=>()=>{if(image)URL.revokeObjectURL(image);},[image]);
  const start = async (render=false,download=false) => {
    if (pending.current) return;
    setImage(null);pending.current = true; setBusy(true); setFailed(false); setNotice(downloadOnly ? '正在准备 GLB…' : '正在检查本机 Blender…');
    try {
      if (s.layers.some(l => l.visible !== false && l.kind === 'image' && !l.img)) throw new Error('设计图片尚未加载完成，请先在设计页加载图片。');
      const device=window.zgAccount&&!download&&!render?await blenderTarget():null;
      if(!downloadOnly&&!download&&!window.zgAccount){
      const response = await fetch('/api/blender/status');
      if (!response.ok) throw new Error('本地 Blender 接口不可用，请通过 npm start 启动。');
      const status = await response.json();
      if (!status.available) throw new Error(status.message || '未找到 Blender，请安装或配置 BLENDER_PATH 后重启本机服务。');
      if (status.busy) throw new Error('本机 Blender 正在处理其他任务，请稍后重试。');
      }
      if (!alive.current) return;
      const animation=!render&&pose==='animation';
      setNotice(animation ? '正在准备模型、贴图与折叠动画…' : '正在准备模型与贴图…');
      setSnapshot({render,device,download, s: { ...s, fold: animation ? 0 : render || pose === 'closed' ? 100 : s.fold, spin: false, naturalMotion: false, check: 'art', stage3d: 'none' }, m: { ...m }, animation });
    } catch (error) {
      if (alive.current) { setNotice(error.message || String(error)); setFailed(true); setBusy(false); }
      pending.current = false;
    }
  };
  const done = value => {
    if(value.image)setImage(URL.createObjectURL(value.image));
    setNotice(value.text); setFailed(!value.ok); setSnapshot(null); setBusy(false); pending.current = false;
  };
  return <div style={{ marginTop: 16, paddingTop: 14, borderTop: "1px solid var(--hairline)" }}>
    <div style={{ fontWeight: 700, marginBottom: 9 }}>{downloadOnly?'GLB 模型与动画下载':'Blender 模型查看 · 本机'}</div>
    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, marginBottom: 9 }}>
      模型状态
      <select value={pose} onChange={e => setPose(e.target.value)} disabled={busy} style={{ padding: '5px 8px', border: "1px solid var(--hairline)", borderRadius: 5 }}>
        <option value="animation">折叠 / 装配过程（6 秒）</option><option value="closed">成型状态</option><option value="current">当前过程态（{Math.round(s.fold)}%）</option>
      </select>
    </label>
    <button data-testid="open-blender" onClick={()=>start()} disabled={busy} style={{ ...btnSt, width: '100%', padding: '9px 0', color: "var(--pink)", fontWeight: 700, opacity: busy ? 0.6 : 1 }}>{busy && !snapshot?.render ? '正在打开…' : downloadOnly?'下载 GLB':'在 Blender 中打开'}</button>
    {window.zgAccount&&<div style={{display:'flex',alignItems:'center',gap:12,marginTop:8}}>
      <button disabled={busy} style={btnSt} onClick={()=>start(false,true)}>下载 GLB</button>
      <a target="_blank" rel="noopener" href="/devices">配置本机 Blender</a>
    </div>}
    {downloadOnly && <p>如需 Cycles 渲染，请先配置「本机连接」，再到「材质与预览」点击拍摄。</p>}
    {LOCAL_BLENDER&&<>
      <button onClick={()=>start(true)} disabled={busy} style={{...btnSt,width:'100%',marginTop:8,padding:'9px 0'}}>{snapshot?.render?'正在渲染…':'Cycles 渲染成型图'}</button>
      <div style={{fontSize:11,lineHeight:1.6,color:'var(--muted)',marginTop:6}}>{window.zgAccount?'使用本机 Blender 与个人渲染设置，生成 PNG 成图。':'固定成型状态 · 独立侧光影棚 · 1260 × 945 PNG。'}</div>
      {image&&<a href={image} download="box3d-cycles.png"><img src={image} alt="下载 Cycles 成型图" style={{display:'block',width:'100%',marginTop:8,borderRadius:6}} /></a>}
    </>}
    {notice && <div role="status" style={{ marginTop: 8, fontSize: 12, lineHeight: 1.6, color: failed ? "var(--danger)" : "var(--create)" }}>{notice}</div>}
    {snapshot && <BlenderJob snapshot={snapshot} onNotice={setNotice} onDone={done} />}
    <div style={{ marginTop: 8, fontSize: 11, lineHeight: 1.6, color: "var(--muted)" }}>沿用当前盒型的折叠或装配预览，在 Blender 按空格播放或拖动时间轴；无过程动画的结构以静态模型打开。打开后可编辑网格、贴图和关键帧，按 F12 用影棚相机渲染。保存的修改保留在电脑上的 .blend 工程中。</div>
  </div>;
}
