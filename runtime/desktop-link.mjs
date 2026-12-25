// Node 22+. The authenticated download embeds the two fixed Blender scripts and the server address.
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import {fileURLToPath} from 'node:url'
import {randomUUID} from 'node:crypto'
import {createInterface} from 'node:readline/promises'
import {spawn} from 'node:child_process'
import {once} from 'node:events'

const scripts=/*STUDIO_SCRIPTS*/null
const server=/*STUDIO_SERVER*/null
const [action,profileArg,...options]=process.argv.slice(2)
const mode=action==='auto'?'pair':action
const profile=profileArg||(mode==='pair'?randomUUID().slice(0,12):'')
if(!server||!scripts)throw Error('请从已登录的网页「本机连接」下载连接程序。')
if(!/^[a-zA-Z0-9_-]{1,48}$/.test(profile))throw Error('请使用网页生成的配置名称。')
const dir=path.join(os.homedir(),'.zero-g','devices')
const file=path.join(dir,profile+'.json')
const script=fileURLToPath(import.meta.url)
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
let config
async function api(route,opts={}){
 const r=await fetch(server+'/api/'+route,{...opts,headers:{...(config?{Authorization:'Bearer '+config.token}:{}),...opts.headers},redirect:'error',signal:AbortSignal.timeout(900000)})
 if(!r.ok){
  const detail=await r.json().catch(()=>({}))
  throw Object.assign(Error(detail.error||'HTTP '+r.status),{status:r.status})
 }
 return r
}
const post=(route,data)=>api('devices/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
async function mcp(){
 const lines=createInterface({input:process.stdin,crlfDelay:Infinity})
 for await(const line of lines){
  if(!line.trim())continue
  let message
  try{
   message=JSON.parse(line)
   const r=await api('member-mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:line})
   if(r.status!==202&&message.id!==undefined)console.log(JSON.stringify(await r.json()))
  }catch(e){
   if(message?.id!==undefined)console.log(JSON.stringify({jsonrpc:'2.0',id:message.id,error:{code:-32000,message:e.status===403?'设备已撤销或已过期，请重新配对。':e.message}}))
  }
 }
}
async function candidates(extra){
 const win=process.platform==='win32'
 const exe=win?'blender.exe':'blender'
 const paths=new Set()
 async function add(p){
  if(!p||!path.isAbsolute(p)||/^[\\/]{2}/.test(p))return
  try{
   if((await fs.stat(p)).isDirectory())p=path.join(p,p.endsWith('.app')?'Contents/MacOS/blender':exe)
   const absolute=await fs.realpath(p)
   if(path.basename(absolute).toLowerCase()===exe&&(await fs.stat(absolute)).isFile())paths.add(absolute)
  }catch{}
 }
 if(extra){
  await add(extra)
  return [...paths]
 }
 const flag=options.indexOf('--blender')
 if(flag>=0)await add(options[flag+1])
 await add(process.env.BLENDER_PATH)
 for(const x of (process.env.PATH||'').split(path.delimiter))await add(path.join(x,exe))
 if(win){
  for(const drive of new Set([process.env.ProgramFiles,'C:/Program Files','D:/Program Files','E:/Program Files'].filter(Boolean))){
   const base=path.join(drive,'Blender Foundation')
   for(const name of (await fs.readdir(base).catch(()=>[])).sort().reverse())if(/^Blender /i.test(name))await add(path.join(base,name))
  }
 }else{
  for(const p of ['/Applications/Blender.app','/usr/bin/blender','/usr/local/bin/blender','/opt/homebrew/bin/blender'])await add(p)
  for(const name of await fs.readdir('/Applications').catch(()=>[]))if(/^Blender.*\.app$/i.test(name))await add(path.join('/Applications',name))
 }
 return [...paths].slice(0,20)
}
async function openProject(bytes,executable,job){
 const root=path.join(os.homedir(),'ZeroG','Blender')
 await fs.mkdir(root,{recursive:true,mode:0o700})
 const folder=await fs.mkdtemp(path.join(root,'Packaging-'+new Date().toISOString().slice(0,10)+'-'))
 const input=path.join(folder,'box.glb'),report=path.join(folder,'result.json'),script=path.join(folder,'import_box.py')
 try{
  await fs.writeFile(input,bytes,{mode:0o600})
  await fs.writeFile(script,scripts['import_box.py'],{mode:0o600})
  const args=['--background','--factory-startup','--disable-autoexec','--python-exit-code','2','--python',script,'--',input,report]
  const child=spawn(executable,args,{cwd:folder,windowsHide:true,stdio:'ignore'})
  job.cancel=()=>child.kill('SIGKILL')
  const timer=setTimeout(job.cancel,220000)
  let code
  try{[code]=await once(child,'close')}finally{clearTimeout(timer);job.cancel=null}
  const result=JSON.parse(await fs.readFile(report,'utf8').catch(()=>'{}'))
  if(code!==0||!result.ok)throw Error('Blender 导入失败，请检查模型或 Blender 版本。')
  const file=path.join(folder,'current-box.blend')
  if(!(await fs.stat(file)).isFile())throw Error('没有生成 Blender 工程。')
  const gui=spawn(executable,['--disable-autoexec',file],{cwd:folder,detached:true,stdio:'ignore'})
  await once(gui,'spawn')
  gui.unref()
  console.log('已打开工程',file)
  await post('finish?job='+job.id,{opened:true,animated:result.animation?.available===true})
 }finally{
  for(const file of [script,input,report])await fs.rm(file,{force:true}).catch(()=>{})
 }
}
async function render(bytes,executable,job,open=false){
 if(bytes.length>500*1024*1024||bytes.length<20||bytes.toString('ascii',0,4)!=='glTF'||bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(16)!==0x4e4f534a)throw Error('无效的 GLB 文件。'); const declared=bytes.readUInt32LE(8); if(declared<20||declared>bytes.length)throw Error('无效的 GLB 文件。'); if(declared!==bytes.length)bytes=bytes.subarray(0,declared)
 const doc=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
 if([...(doc.buffers||[]),...(doc.images||[])].some(item=>item.uri&&!/^data:/.test(item.uri)))throw Error('模型不可引用本机或外部文件。')
 if(open)return openProject(bytes,executable,job)
 const node=doc.nodes?.find(n=>n.extras?.box3dStudio)||doc.scenes?.find(n=>n.extras?.box3dStudio)
 const shot=JSON.parse(node?.extras?.box3dStudio||'null')
 if(shot?.version!==1||!shot.camera)throw Error('模型缺少工作台镜头。')
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'zg-cycles-'))
 try{
  const folder=path.join(temp,'scripts','blender'),hdr=path.join(temp,'public','hdri')
  await fs.mkdir(folder,{recursive:true});await fs.mkdir(hdr,{recursive:true})
  for(const f of ['render_studio.py','studio_shot.py'])await fs.writeFile(path.join(folder,f),scripts[f])
  if(/^(?:studio_small_0[389]|photo_studio_01|cyclorama_hard_light|white_studio_0[36])$/.test(shot.environment)){
   const image=await api('devices/hdr?name='+encodeURIComponent(shot.environment))
   await fs.writeFile(path.join(hdr,shot.environment+'_1k.hdr'),Buffer.from(await image.arrayBuffer()))
  }
  const input=path.join(temp,'box.glb'),output=path.join(temp,'studio.png')
  await fs.writeFile(input,bytes)
  const args=['--background','--factory-startup','--disable-autoexec','--python-exit-code','2','--python',path.join(folder,'render_studio.py'),'--',input,output]
  const deadline=Date.now()+870000
  for(const cpu of [false,true]){
   const env=cpu?{...process.env,ZERO_G_CYCLES_CPU:'1'}:process.env
   const child=spawn(executable,args,{env,stdio:['ignore','pipe','pipe'],windowsHide:true,cwd:os.tmpdir()})
   let last='',gpuMemoryError=false
   const outputLine=chunk=>{
    last=(last+chunk.toString()).slice(-1800)
    if(/out of GPU memory|CUDA_ERROR_OUT_OF_MEMORY|HIP_ERROR_OUT_OF_MEMORY/i.test(last))gpuMemoryError=true
   }
   child.stdout.on('data',outputLine);child.stderr.on('data',outputLine)
   job.cancel=()=>child.kill('SIGKILL')
   const timer=setTimeout(job.cancel,deadline-Date.now())
   let code,signal
   try{[code,signal]=await once(child,'close')}finally{clearTimeout(timer);job.cancel=null}
   if(code===0)break
   if(cpu||signal||!gpuMemoryError||Date.now()>=deadline){
    console.error(last)
    throw Error('Cycles 未完成，请查看电脑连接程序中的 Blender 日志。')
   }
   console.log('显存不足，正在改用 CPU 重新渲染…')
  }
  const report=JSON.parse(await fs.readFile(path.join(temp,'studio.json'),'utf8'))
  if(!Number.isFinite(report.maxErrorPx))throw Error('缺少镜头核对结果。')
  await api('devices/finish?job='+job.id,{method:'POST',headers:{'Content-Type':'image/png','X-Box3D-Projection-Error':String(report.maxErrorPx)},body:await fs.readFile(output)})
  console.log('已回传成图。')
 }finally{await fs.rm(temp,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>console.error('请在稍后清理本机临时渲染目录。'))}
}
async function listen(){
 const paths=await candidates()
 for(const location of config.extra||[]){
  const [valid]=await candidates(location)
  if(valid&&!paths.includes(valid))paths.push(valid)
 }
 let answered=null,asking=false
 async function approve(ask){
  asking=true
  try{
   if(!process.stdin.isTTY){console.log('自定义路径需要交互式终端，请通过 --blender 添加。');return}
   const rl=createInterface({input:process.stdin,output:process.stdout})
   const controller=new AbortController()
   const timer=setTimeout(()=>controller.abort(),110000)
   let answer=''
   try{
    answer=await rl.question('工作台请求添加本机 Blender 路径 '+JSON.stringify(ask.path)+'。请确认该路径是你安装的 Blender，输入 YES 允许使用：',{signal:controller.signal})
   }catch{}finally{clearTimeout(timer);rl.close()}
   if(answer!=='YES')return
   const [valid]=await candidates(ask.path)
   if(!valid){console.log('未找到 Blender，请检查安装目录。');return}
   if(!paths.includes(valid))paths.unshift(valid)
   config.extra=[...new Set([valid,...(config.extra||[])])].slice(0,12)
   await fs.writeFile(file,JSON.stringify(config),{mode:0o600})
   console.log('路径已添加，请回到网页选择并保存。')
  }finally{answered=ask.id;asking=false}
 }
 console.log('已连接',server,config.user,'配置',profile)
 console.log('MCP 客户端配置',JSON.stringify({mcpServers:{'zero-g':{command:process.execPath,args:[script,'mcp',profile]}}},null,2))
 console.log('Blender',paths.length?paths:'未检测到，请在启动时加 --blender 和本机 Blender 路径。')
 console.log('等待网页 Cycles 拍摄，保持本窗口开启。')
 let job=null
 process.once('SIGINT',()=>{job?.cancel?.();process.exit(0)})
 for(;;){
  try{
   const r=await post('poll',{paths,answered,open:true})
   const id=r.headers.get('x-job')
   if(id){
    const target=decodeURIComponent(r.headers.get('x-blender')||'')
    if(!paths.includes(target))throw Error('未批准此 Blender 路径')
    const bytes=Buffer.from(await r.arrayBuffer())
    const open=r.headers.get('x-operation')==='open'
    job={id};console.log(open?'正在打开 Blender 工程…':'正在调用 Blender Cycles…')
    render(bytes,target,job,open).catch(async e=>{
     console.error(e.message)
     await post('finish?job='+id,{error:e.message}).catch(()=>{})
    }).finally(()=>{if(job?.id===id)job=null})
   }else{
    const {active,ask}=await r.json()
    if(ask&&!asking&&ask.id!==answered)approve(ask).catch(e=>console.error(e.message))
    if(job&&active!==job.id)job.cancel?.()
   }
  }catch(e){
   if([401,403].includes(e.status)){job?.cancel?.();throw Error('连接已撤销或过期。')}
   console.error('正在重连',e.message);await sleep(4000)
  }
  await sleep(2200)
 }
}
const resume=action==='auto'&&await fs.stat(file).catch(e=>{if(e.code!=='ENOENT')throw e})
if(mode==='pair'&&!resume){
 console.log('连接服务器',server)
 const rl=createInterface({input:process.stdin,output:process.stdout})
 const code=await rl.question('请输入网页「本机连接」中生成的配对码：')
 rl.close()
 await fs.mkdir(dir,{recursive:true,mode:0o700})
 if(await fs.stat(file).catch(()=>null))throw Error('此配置已存在，请用新名称配对。')
 config=await (await post('pair',{code:code.trim(),name:os.hostname(),profile,script,node:process.execPath})).json()
 await fs.writeFile(file,JSON.stringify({...config,server}),{mode:0o600,flag:'wx'})
 if(action!=='auto')console.log('下次启动',JSON.stringify(process.execPath),JSON.stringify(script),'start',profile)
 await listen()
}else{
 config=JSON.parse(await fs.readFile(file,'utf8'))
 if(config.server!==server)throw Error('此配置属于另一台服务器。')
 if(mode==='mcp')await mcp()
 else if(mode==='start'||resume)await listen()
 else throw Error('请选择 pair、start 或 mcp。')
}
