export class RenderDeviceError extends Error {}

// Only trust paths reported by the current account's live connector.
export function chooseRenderDevice(devices, preferred) {
  if (!devices.length) throw new RenderDeviceError('请在「本机连接」中配对电脑。');
  const online = devices.filter(pc => pc.online);
  const ready = online.filter(pc => pc.path && pc.paths.includes(pc.path));
  const selected = devices.find(pc => pc.id === preferred);
  if (selected && !selected.online) throw new RenderDeviceError('已选电脑离线，请启动连接程序或切换电脑。');
  if (selected && !ready.includes(selected)) {
    throw new RenderDeviceError(selected.paths.length ? '请重新选择 Blender 并保存设置。' : '电脑已连接，请在「本机连接」中添加 Blender 安装路径。');
  }
  if (selected) return selected;
  if (ready.length === 1) return ready[0];
  if (ready.length > 1) throw new RenderDeviceError('多台电脑可用，请在「本机连接」中选择一台并保存。');
  if (!online.length) throw new RenderDeviceError('电脑已配对，请启动本机连接程序。');
  throw new RenderDeviceError('电脑已连接，请在「本机连接」中检查 Blender 安装路径。');
}

export async function renderDevice(signal) {
  const res = await fetch('/api/devices/list',{cache:'no-store',signal});
  const data = await res.json();
  if (!res.ok) throw new RenderDeviceError(data.error || '无法获取渲染设备，请刷新后重试。');
  const prefs = window.zgPreferences;
  const preferred = prefs.getItem('cycles.device');
  const pc = chooseRenderDevice(data.devices, preferred);
  if (pc.id !== preferred) prefs.setItem('cycles.device',pc.id);
  return pc;
}

export async function blenderTarget(signal){
  const pc=await renderDevice(signal);
  if(!pc.open)throw new RenderDeviceError('请点「配置本机 Blender」更新连接程序，保留原配对。');
  return pc.id;
}

export async function openInBlender(device,buffer,signal){
  if(buffer.byteLength>100*1024*1024)throw Error('模型超过 100 MB，请从交付页选择成型状态。');
  const response=await fetch('/api/devices/open?device='+encodeURIComponent(device),{
    method:'POST',headers:{'Content-Type':'application/octet-stream'},body:buffer,signal
  });
  const result=await response.json();
  if(!response.ok||!result.ok)throw Error(result.error||'Blender 导入失败');
  return result;
}
