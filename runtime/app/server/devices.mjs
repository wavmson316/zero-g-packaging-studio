import {randomBytes,randomUUID,createHash} from 'node:crypto'
import {readFileSync,writeFileSync,existsSync,renameSync} from 'node:fs'
import {readFile,mkdir,writeFile,readdir} from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import {macLauncher} from './mac-launcher.mjs'

const root=path.dirname(process.env.OPENBOX3D_DATA_DIR)
const filename=path.join(root,'Account','devices.json')
const paired=!process.env.ZERO_G_MEMBER_PROCESS&&existsSync(filename)?JSON.parse(readFileSync(filename,'utf8')):[]
const codes=new Map(),online=new Map(),jobs=new Map(),requests=new Map()
const digest=t=>createHash('sha256').update(t).digest('hex')
const persist=()=>{
 writeFileSync(filename+'.tmp',JSON.stringify(paired),{mode:0o600})
 renameSync(filename+'.tmp',filename)
}
const view=d=>({id:d.id,name:d.name,expires:d.expires,online:Date.now()-(online.get(d.id)?.time||0)<18000,
 open:!!online.get(d.id)?.open,pending:requests.has(d.id),paths:online.get(d.id)?.paths||[],path:d.path||'',profile:d.profile,script:d.script,node:d.node})
function remove(id){
 const i=paired.findIndex(d=>d.id===id)
 if(i<0)return
 paired.splice(i,1)
 online.delete(id);requests.delete(id)
 const job=jobs.get(id)
 if(job)job.fail('设备已解除配对')
}
export function revokeDevices(owner){
 for(const [code,x] of codes)if(x.owner===owner)codes.delete(code)
 for(const d of paired.filter(v=>v.owner===owner))remove(d.id)
 persist()
}
export function deviceOf(req,accounts){
 const token=req.headers.authorization?.match(/^Bearer ([0-9a-f]{64})$/)?.[1]
 if(!token)return
 const d=paired.find(v=>v.hash===digest(token)&&v.expires>Date.now())
 const actor=d&&accounts.active(d.owner)
 return actor&&{actor,d}
}
export async function binary(req,max){
 const parts=[];let n=0
 for await(const buf of req){n+=buf.length;if(n>max)throw Error('文件超出限制');parts.push(buf)}
 return Buffer.concat(parts)
}
async function requestData(req){return JSON.parse((await binary(req,32768)).toString())}
const fail=(json,error)=>json(400,{error})
const asset=(url)=>readFileSync(new URL(url,import.meta.url),'utf8')
async function download(res,origin,format,existing){
 const scripts=Object.fromEntries(['render_studio.py','studio_shot.py','import_box.py'].map(name=>[name,asset('../scripts/blender/'+name)]))
 if(format==='mac'){
  const client=asset('../../desktop-link-mac.py')
   .replace('None  # STUDIO_SCRIPTS',()=>JSON.stringify(scripts))
   .replace('None  # STUDIO_SERVER',()=>JSON.stringify(origin))
  const data=await macLauncher(existing||randomUUID(),client)
  res.writeHead(200,{'Content-Type':'application/x-tar','Content-Disposition':'attachment; filename="ZeroG-Link-Mac.tar"','Cache-Control':'no-store'})
  return res.end(data)
 }
 const windows=format==='launcher'
 const source=asset('../../desktop-link.mjs').replace('/*STUDIO_SCRIPTS*/null',()=>JSON.stringify(scripts)).replace('/*STUDIO_SERVER*/null',()=>JSON.stringify(origin))
 const name=windows?'zero-g-link.cmd':'zero-g-link.mjs'
 res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="'+name+'"','Cache-Control':'no-store'})
 if(!windows)return res.end(source)
 // Keep the downloaded file self-contained and the MCP script at a stable path.
 const profile=existing||randomUUID()
 const bootstrap=[
  "const fs=require('node:fs'),path=require('node:path')",
  "const dir=path.join(require('node:os').homedir(),'.zero-g','devices')",
  "fs.mkdirSync(dir,{recursive:true,mode:0o700})",
  "const script=path.join(dir,'"+profile+"-studio.mjs')",
  "const data=fs.readFileSync(process.argv[1],'ascii').trimEnd().split('\\n').pop()",
  "const bytes=Buffer.from(data,'base64')",
  "if(!fs.existsSync(script))fs.writeFileSync(script,bytes,{flag:'wx',mode:0o600})",
  "if(!fs.readFileSync(script).equals(bytes))throw Error('Please download a new launcher')",
  "process.argv=[process.execPath,script,'auto','"+profile+"']",
  "import(require('node:url').pathToFileURL(script).href)"
 ].join(';')
 const lines=[
  '@echo off','setlocal','chcp 65001 >nul','title ZeroG Link',
  `node -e "process.exit(parseInt(process.versions.node) < 22 ? 1 : 0)" 2>nul`,
  'if errorlevel 1 (','  echo 请先安装 Node.js 22 或更高版本，然后重新双击此文件。','  pause','  exit /b 1',')',
  'node -e "'+bootstrap+'" "%~f0"',
  'if errorlevel 1 pause','exit /b',Buffer.from(source).toString('base64'),''
 ]
 res.end(lines.join('\r\n'))
}
function available(d){return paired.includes(d)&&d.expires>Date.now()}
export async function devices(req,res,actor,auth,json,accounts){
 const url=new URL(req.url,'http://'+req.headers.host),route=url.pathname.slice('/api/devices/'.length)
 const post=req.method==='POST'
 if(req.headers.origin&&req.headers.origin!==url.origin)return json(403,{error:'来源错误'})
 if(route==='pair'&&post){
  const body=await requestData(req)
  const code=digest(String(body.code||'').trim())
  const pair=codes.get(code)
  if(!pair||pair.until<Date.now()||!accounts.active(pair.owner))return fail(json,'配对码已失效，请重新生成。')
  codes.delete(code)
  const secret=randomBytes(32).toString('hex')
  if(!/^[a-zA-Z0-9_-]{1,48}$/.test(body.profile))return fail(json,'无效的电脑配置名')
  const d={owner:pair.owner,hash:digest(secret),id:randomUUID(),expires:Date.now()+90*86400000,
   node:String(body.node||'node').slice(0,500),name:String(body.name||'我的电脑').slice(0,80),profile:String(body.profile||'').slice(0,50),script:String(body.script||'').slice(0,500)}
  paired.push(d);persist()
  return json(200,{token:secret,id:d.id,user:accounts.active(d.owner).user})
 }
 if(auth){
  const d=auth.d
  if(route==='hdr'&&!post){
   const name=url.searchParams.get('name')
   if(!/^[a-z0-9_]{2,64}$/.test(name))return fail(json,'未知灯光环境')
   const data=await readFile(new URL('../../dist/local/hdri/'+name+'_1k.hdr',import.meta.url))
   res.writeHead(200,{'Content-Type':'application/octet-stream'});return res.end(data)
  }
  if(!post)return json(405,{error:'需要 POST'})
  if(route==='poll'){
   const body=await requestData(req)
   if(!available(d))return json(401,{error:'设备失效'})
   const paths=Array.isArray(body.paths)?body.paths.filter(p=>typeof p==='string'&&p.length<600).slice(0,20):[]
   const now=Date.now()
   const lastOpen=body.open===true?now:online.get(d.id)?.lastOpen||0
   online.set(d.id,{time:now,paths,open:now-lastOpen<18000,lastOpen})
   if(!d.path&&paths.length){d.path=paths[0];persist()}
   const job=jobs.get(d.id)
   const ask=requests.get(d.id)
   if(ask&&(ask.until<Date.now()||ask.id===body.answered))requests.delete(d.id)
   if(!job||job.claimed||(job.open&&body.open!==true))return json(200,{active:job?.id||null,ask:!job?requests.get(d.id):undefined})
   job.claimed=true
   res.writeHead(200,{'Content-Type':'application/octet-stream','X-Job':job.id,'X-Operation':job.open?'open':'render','X-Blender':encodeURIComponent(job.path),'Cache-Control':'no-store'})
   res.end(job.glb);job.glb=null;return
  }
  if(route==='finish'){
   const job=jobs.get(d.id)
   if(!job||job.id!==url.searchParams.get('job')||!job.claimed)return fail(json,'任务已取消')
   if(req.headers['content-type']==='application/json'){
    const {error,opened,animated}=await requestData(req)
    if(job.open&&opened===true){job.opened(animated===true);return json(200,{ok:true})}
    job.fail(String(error||'本机渲染失败').slice(0,250))
   }else{
    if(job.open)return fail(json,'请返回 Blender 打开结果')
    const png=await binary(req,50*1024*1024)
    const error=Number(req.headers['x-box3d-projection-error'])
    if(!Number.isFinite(error)||png.length<8||png.toString('hex',0,8)!=='89504e470d0a1a0a')return fail(json,'无效成图')
    job.done(png,error)
   }
   return json(200,{ok:true})
  }
  return json(403,{error:'设备未授权'})
 }
 if(!actor)return json(401,{error:'请先登录'})
 if(req.method==='GET'&&['helper','launcher','mac'].includes(route)){
  const id=url.searchParams.get('device')
  const pc=id&&paired.find(v=>v.owner===actor.id&&v.id===id&&available(v))
  if(id&&!pc)return fail(json,'该电脑已解除配对，请刷新。')
  return download(res,url.origin,route,pc?.profile)
 }
 if(!post&&route==='list')return json(200,{devices:paired.filter(d=>d.owner===actor.id&&available(d)).map(view)})
 if(!post||req.headers.origin!==url.origin)return json(403,{error:'请从工作台操作'})
 if(route==='code'){
  for(const [k,v] of codes)if(v.until<Date.now()||v.owner===actor.id)codes.delete(k)
  const code=randomBytes(16).toString('hex')
  codes.set(digest(code),{owner:actor.id,until:Date.now()+300000})
  return json(200,{code})
 }
 const d=paired.find(v=>v.owner===actor.id&&v.id===url.searchParams.get('device')&&available(v))
 if(!d)return fail(json,'请先在「本机连接」中配对本机。')
 if(route==='revoke'){remove(d.id);persist();return json(200,{ok:true})}
 if(route==='path'){
  const {path:input}=await requestData(req)
  if(!view(d).online)return fail(json,'请先启动本机连接程序。')
  if(typeof input!=='string'||!input.trim()||input.length>500||/[\x00-\x1f\x7f]/.test(input))return fail(json,'请填写有效的 Blender 安装目录。')
  requests.set(d.id,{id:randomUUID(),path:input.trim(),until:Date.now()+120000})
  return json(200,{ok:true})
 }
 if(route==='select'){
  const body=await requestData(req)
  if(!view(d).paths.includes(body.path))return fail(json,'请选择连接程序已确认的 Blender 路径。')
  d.path=body.path;persist();return json(200,{ok:true})
 }
 if(route==='render'||route==='open'){
  const open=route==='open'
  const state=view(d)
  if(!state.online||!state.paths.includes(d.path))return fail(json,'请启动本机连接程序并选择 Blender。')
  if(open&&!state.open)return fail(json,'请在「配置本机 Blender」中更新连接程序，再打开模型。')
  if(jobs.has(d.id))return fail(json,'这台电脑正在渲染，请稍后重试。')
  const glb=await binary(req,100*1024*1024)
  if(!available(d)||jobs.has(d.id)||glb.toString('ascii',0,4)!=='glTF')return fail(json,'模型或设备已变化，请重试。')
  const id=randomUUID()
  const clear=()=>{clearTimeout(timer);jobs.delete(d.id)}
  const job={id,glb,open,path:d.path,opened:animated=>{
   if(jobs.get(d.id)?.id!==id)return
   clear();if(!res.destroyed)json(200,{ok:true,animation:{available:animated}})
  },fail:message=>{
   if(jobs.get(d.id)?.id!==id)return
   clear();if(!res.destroyed)json(409,{error:message})
  },done:(png,error)=>{
   if(jobs.get(d.id)?.id!==id)return
   clear();res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'no-store','X-Box3D-Projection-Error':String(error)});res.end(png)
  }}
  const timer=setTimeout(()=>job.fail(open?'打开 Blender 超时':'渲染超时'),open?240000:900000)
  jobs.set(d.id,job)
  res.once('close',()=>{if(jobs.get(d.id)?.id===id)clear()})
  return
 }
 return fail(json,'未知设备操作')
}
export async function readRenders(req,res,json){
 const folder=path.join(root,'Renders')
 const name=new URL(req.url,'http://localhost').searchParams.get('name')
 const valid=n=>/^Cycles-[0-9TZ-]+-[a-f0-9]{8}[.]png$/.test(n)
 if(!name){
  const names=await readdir(folder).catch(e=>{if(e.code==='ENOENT')return [];throw e})
  return json(200,{names:names.filter(valid).sort().reverse()})
 }
 if(!valid(name))return json(400,{error:'无效成图名称'})
 const bytes=await readFile(path.join(folder,name))
 res.writeHead(200,{'Content-Type':'image/png','Content-Disposition':'attachment; filename="'+name+'"','Cache-Control':'private, no-store'})
 res.end(bytes)
}
export async function saveRender(req,json){
 const bytes=await binary(req,50*1024*1024)
 const meta=await sharp(bytes,{limitInputPixels:32000000}).metadata()
 if(meta.format!=='png')return fail(json,'请上传 PNG 成图')
 const name='Cycles-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID().slice(0,8)+'.png'
 const dir=path.join(root,'Renders')
 await mkdir(dir,{recursive:true,mode:0o700})
 await writeFile(path.join(dir,name),bytes,{flag:'wx',mode:0o600})
 return json(200,{name})
}
