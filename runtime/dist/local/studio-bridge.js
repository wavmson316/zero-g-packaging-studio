(() => {
  const events=new EventTarget()
  function notify(data){
    if(data.openUrl){const url=new URL(data.openUrl,location.href);data.openUrl=url.pathname+url.search+url.hash}
    events.dispatchEvent(new MessageEvent('message',{data}))
  }
  const post=(url,data)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  window.studioBridge={addEventListener:events.addEventListener.bind(events),async postMessage(data){
    if(typeof data==='string'){
      if(data==='archive')alert('项目和设计档案保存在 NAS 数据目录中。')
      return
    }
    if(data.action==='local64')return notify({local64:{ids:{Codex:[],WorkBuddy:[],DSH:[]},commands:{}}})
    if(data.action==='blenderSettings')return notify({blenderError:'请在桌面版中配置 Blender'})
    try{
      const r=await post('/api/studio-assistant',data)
      if(r.status===401)return location.replace('/')
      const reader=r.body.getReader(), decoder=new TextDecoder();let pending=''
      for(;;){const {done,value}=await reader.read();pending+=decoder.decode(value,{stream:!done});const lines=pending.split('\n');pending=lines.pop();for(const line of lines)if(line)notify(JSON.parse(line));if(done)break}
      if(pending)notify(JSON.parse(pending))
    }catch{notify({error:'助手连接中断，请刷新页面重试。'})}
  }}
  const bar=document.createElement('div');bar.id='nas-actions'
  const style=document.createElement('style');style.textContent=`#nas-actions{display:flex;align-items:center;gap:6px}#nas-actions button{cursor:pointer;border:1px solid #85858555;background:transparent;color:inherit;font:inherit;border-radius:8px;padding:6px 10px;white-space:nowrap}#nas-actions button:first-child{background:#cdf960;color:#151818;font-weight:600}.zg-cycle-trigger{display:none!important}`;document.head.append(style)
  for(const [text,action] of [['AI 助手',()=>window.openStudioAI()],['账号',()=>location.assign('/account')],['退出',async()=>{await post('/api/account',{logout:true});location.replace('/')}]] ){
    const b=document.createElement('button');b.textContent=text;b.onclick=action;bar.append(b)
  }
  function mount(){const host=document.querySelector('.home-topbar-actions,.desktop-actions,header:not(dialog header)');if(host&&!host.closest('dialog')&&bar.parentNode!==host)host.append(bar)}
  new MutationObserver(mount).observe(document.body,{childList:true,subtree:true});mount()
})()
