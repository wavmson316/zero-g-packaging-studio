import {fork} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {request} from 'node:http'
import path from 'node:path'

// Each active member gets independent module state, assistant settings and project locks.
const workers=new Map()
const root=path.join(path.dirname(process.env.OPENBOX3D_DATA_DIR),'Users')
export function stopWorkspace(id){
 const entry=workers.get(id)
 if(!entry)return
 workers.delete(id)
 if(entry.process.connected)entry.process.disconnect()
 else entry.process.kill('SIGTERM')
}
function workspace(actor){
 if(workers.has(actor.id))return workers.get(actor.id)
 if(!actor.directory||path.basename(actor.directory)!==actor.directory||actor.directory!==actor.user+'-'+actor.id.slice(0,8))throw Error('无效目录')
 const secret=randomBytes(32).toString('hex')
 const env={...process.env,OPENBOX3D_DATA_DIR:path.join(root,actor.directory,'Projects'),OPENBOX3D_PORT:'0',ZERO_G_HOST:'127.0.0.1',ZERO_G_CONTAINER_MCP:'0',ZERO_G_MEMBER_PROCESS:secret,ZERO_G_SHARED_FILE:path.join(path.dirname(root),'Assistant','providers.json')}
 delete env.ZERO_G_WEB_PASSWORD;delete env.ZERO_G_INITIAL_PASSWORD
 const child=fork(new URL('./index.mjs',import.meta.url),[],{env,execArgv:[],windowsHide:true,stdio:['ignore','ignore','inherit','ipc']})
 const entry={process:child,secret,last:Date.now(),count:0}
 workers.set(actor.id,entry)
 entry.ready=new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{child.kill();reject(Error('启动超时'))},30000)
  child.once('message',m=>{if(Number.isInteger(m.port)){clearTimeout(timer);resolve(m.port)}})
  const end=()=>{
   clearTimeout(timer)
   if(workers.get(actor.id)===entry)workers.delete(actor.id)
   reject(Error('工作区服务已停止'))
  }
  child.once('error',end);child.once('exit',end)
 })
 return entry
}
const reap=setInterval(()=>{
 for(const [id,entry] of workers)if(!entry.count&&Date.now()-entry.last>300000)stopWorkspace(id)
},60000)
reap.unref()
export async function closeWorkspaces(){
 await Promise.all([...workers].map(([id,{process:child}])=>new Promise(resolve=>{
  child.once('exit',resolve);stopWorkspace(id)
 })))
}
export async function forwardMember(actor,req,res,json){
 const entry=workspace(actor)
 entry.count++
 res.once('close',()=>{entry.count--;entry.last=Date.now()})
 try{
  const port=await entry.ready
  if(res.destroyed)return
  const headers={'x-zg-worker':entry.secret}
  if(req.zgMcp)headers['x-zg-mcp-origin']=req.zgMcp
  for(const name of ['content-type','content-length','if-match','if-none-match','accept','range'])if(req.headers[name])headers[name]=req.headers[name]
  if(req.headers.origin)headers.origin='http://127.0.0.1:'+port
  const out=request({host:'127.0.0.1',port,path:req.url,method:req.method,headers},reply=>{
   const h={...reply.headers,'cache-control':'private, no-store'}
   for(const key of ['connection','transfer-encoding','set-cookie','keep-alive'])delete h[key]
   res.writeHead(reply.statusCode,h)
   reply.on('error',()=>res.destroy());reply.pipe(res)
  })
  out.on('error',()=>{if(!res.headersSent&&!res.destroyed)json(503,{error:'个人工作区连接中断，请刷新。'});else res.destroy()})
  res.once('close',()=>out.destroy())
  req.pipe(out)
 }catch{return json(503,{error:'个人工作区暂时不可用，请稍后重试。'})}
}
