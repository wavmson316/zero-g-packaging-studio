(() => {
  const events=new EventTarget()
  function notify(data){
    if(data.openUrl){const url=new URL(data.openUrl,location.href);data.openUrl=url.pathname+url.search+url.hash}
    events.dispatchEvent(new MessageEvent('message',{data}))
  }
  const post=(url,data)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  window.studioBridge={addEventListener:events.addEventListener.bind(events),async postMessage(data){
    if(typeof data==='string'){
      if(data==='mcp')alert('外部 MCP 需要管理员在 Docker 中启用连接。请在电脑上的 Codex 或 WorkBuddy 中配置标准输入输出连接，再让助手用 box3d_context 查看并绑定当前项目。图片可放入 NAS 的 MCP-Inbox 文件夹。详见 WEB-DEPLOY.md。')
      if(data==='archive'||data==='directory')window.openDesignMedia?.()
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
  const admin=window.zgAccount==='admin'
  const accountLabel=admin?'用户管理':'账号'
  const bar=document.createElement('div');bar.id='nas-actions'
  const style=document.createElement('style')
  style.textContent=`
    #nas-actions{display:inline-flex;order:1;flex:none;align-items:center;gap:6px;flex-wrap:nowrap;white-space:nowrap}
    #nas-actions button{cursor:pointer;border:1px solid #85858555;background:transparent;color:inherit;font:inherit;border-radius:8px;padding:6px 10px;white-space:nowrap;display:inline-flex;align-items:center;gap:6px}
    #nas-actions button[data-count]{position:relative}
    #nas-actions button[data-count]:not([data-count=""])::after{content:attr(data-count);position:absolute;right:-7px;top:-9px;min-width:17px;padding:1px 4px;line-height:15px;font-size:11px;color:#192010;background:#cefa55;border-radius:10px}
    #nas-actions button:hover{border-color:#cdf960}
    #nas-actions svg,.desktop-actions .prefs60 svg{width:16px;height:16px;flex:none}
    .zg-cycle-trigger{display:none!important}
    :root header :is(.home-topbar-actions,.workspace-actions):has(>#nas-actions){
      display:flex;flex-wrap:nowrap;align-items:center;white-space:nowrap
    }
    @media(max-width:1350px){
      #nas-actions button{padding:6px}
      #nas-actions button span{display:none}
      :root header .home-topbar-actions:has(>#nas-actions){gap:6px}
      :root header :is(.workspace-actions,.home-topbar-actions) .codex-status .connection-state{display:none}
    }
    @media(min-width:1151px){#nas-actions button[data-count] span{display:inline}}
    @media(max-width:1150px){
      :root header .home-topbar-actions:has(>#nas-actions)>.button{padding-inline:6px}
      :root header .workspace-actions:has(>#nas-actions)>.button:not(.codex-status) span:not(.notification-count){display:none}
    }
    @media(min-width:961px) and (max-width:1050px){
      :root .home-topbar:has(#nas-actions){gap:8px;padding-inline:16px}
      :root .home-topbar-actions:has(>#nas-actions)>.muted{display:none}
    }
    @media(max-width:750px){
      .home-topbar-actions #nas-actions{order:0}
      :root header .home-topbar-actions:has(>#nas-actions){flex-wrap:wrap;justify-content:center;max-width:100%;gap:4px}
      :root header .home-topbar-actions:has(>#nas-actions)>*{flex:none}
      :root header .workspace-actions:has(>#nas-actions){gap:3px}
      :root header .workspace-actions:has(>#nas-actions)>.button{margin:0;padding-inline:5px}
      :root header .workspace-actions .codex-status>span:first-of-type{display:none}
    }
  `
  document.head.append(style)
  const icon=(path,label)=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>'
  for(const [text,path,action] of [[accountLabel,'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',()=>location.assign(admin?'/admin':'/account')],['退出','M10 17l5-5-5-5M15 12H3M21 3v18',async()=>{await post('/api/account',{logout:true});try{localStorage.setItem('zg.login.changed',Date.now().toString())}catch{}location.replace('/')}]] ){
    const b=document.createElement('button');b.type='button';b.innerHTML=icon(path,text)+'<span>'+text+'</span>';b.title=text;b.setAttribute('aria-label',text);b.onclick=action;bar.append(b)
  }
  if(admin){
    const b=bar.firstElementChild
    function showCount(count){
      b.dataset.count=count||''
      b.title=count?'用户管理 · '+count+' 个待审批':'用户管理'
    }
    showCount(Number(document.querySelector('meta[name=zg-pending]')?.content))
    setInterval(async()=>{if(!document.hidden)try{
      const r=await fetch('/api/me')
      if(r.ok)showCount((await r.json()).pending)
    }catch{}},30000)
  }
  function mount(){
    // Keep the native primary action as :last-child and place account controls at the right via flex order.
    const host=document.querySelector('.home-topbar > .home-topbar-actions, .workspace-header > .workspace-actions')
    if(host&&bar.parentNode!==host)host.prepend(bar)
    for(const b of document.querySelectorAll('button'))if(/^设置$/.test(b.textContent.trim())&&!b.querySelector('svg')){b.innerHTML=icon('M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.7 1.7-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.1h-2.4v-.1a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1-1.7-1.7.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1H7v-2.4h.1a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1L10 6.9l.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6v-.1h2.4v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1 1.7 1.7-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.1V14h-.1a1.7 1.7 0 0 0-1.6 1z','设置')+'<span>设置</span>'}
  }
  new MutationObserver(mount).observe(document.body,{childList:true,subtree:true});mount()
})()
