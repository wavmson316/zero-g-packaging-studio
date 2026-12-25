import {devices,deviceOf,saveRender,readRenders} from './devices.mjs'
import {chooseModels} from '../../relay.mjs'
import {memberMcp} from './member-mcp.mjs'
import {mediaRequest} from './web-media.mjs'
import {readFileSync} from 'node:fs'
import {webRequest} from '../../assistant.mjs'
import {internalToken} from './web-token.mjs'
import {createAccounts} from './accounts.mjs'
import {forwardMember} from './user-workspaces.mjs'

const worker=process.env.ZERO_G_MEMBER_PROCESS
const accounts=worker?null:createAccounts()
const page=readFileSync(new URL('./web-login.html',import.meta.url))
const home=readFileSync(new URL('../../dist/local/index.html',import.meta.url),'utf8').replace('<script type="module"','<script defer src="/studio-bridge.js?v=devices1"></script><script defer src="/studio-assistant.js"></script><script type="module"')
const ui=readFileSync(new URL('../../assistant-ui.js',import.meta.url),'utf8').split(';if(window.top===window&&location.origin===')[0]
  .replace(" || location.origin!=='http://127.0.0.1:58176'",'')
  .replaceAll('window.chrome.webview','window.studioBridge')
  .replaceAll('localStorage.', 'window.zgPreferences.')
  .replace('密钥由当前 Windows 账户加密保存。','密钥保存在 NAS 私有配置目录。')
  .replace('正在加密保存','正在保存').replace('其他 Windows 账户的密钥无法使用','无法读取 NAS 配置')
  .replace('点击设备授权查看机器码或输入激活码。','局域网版 · 请在模型与中转站配置 API。')
  .replace("license63.id='zgLicense63'","license63.hidden=true")

const accountPage=readFileSync(new URL('./user-management.html',import.meta.url),'utf8')
const scopeScript=readFileSync(new URL('./account-scope.js',import.meta.url),'utf8')
async function bodyOf(req,max){
 const chunks=[];let size=0
 for await(const part of req){
  size+=part.length
  if(size>max)throw Error('请求过大')
  chunks.push(part)
 }
 const data=JSON.parse(Buffer.concat(chunks).toString())
 if(!data||Array.isArray(data)||typeof data!=='object')throw Error('请求无效')
 return data
}
async function handle(req,res,next){
 const url=req.url.split('?')[0]
 const local=req.socket.remoteAddress==='127.0.0.1'
 if(local&&req.headers['x-studio-internal']===internalToken&&url.startsWith('/api/'))return next()
 const type=(mime,body)=>{res.writeHead(200,{'Content-Type':mime,'Cache-Control':'private, no-store','X-Frame-Options':'DENY'});res.end(body)}
 const html=body=>type('text/html; charset=utf-8',body)
 const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'private, no-store'});res.end(JSON.stringify(data))}
 const post=req.method==='POST'&&req.headers.origin==='http://'+req.headers.host&&req.headers['content-type']==='application/json'
 if(worker){
  if(!local||req.headers['x-zg-worker']!==worker||!url.startsWith('/api/'))return json(403,{error:'需要个人工作区授权。'})
 }else{
  const auth=deviceOf(req,accounts)
  if(url==='/api/member-mcp'){
   if(!auth||req.method!=='POST'||req.headers.origin)return json(403,{error:'请先配对 MCP 设备。'})
   req.zgMcp='http://'+req.headers.host
   if(auth.actor.role==='member')return forwardMember(auth.actor,req,res,json)
   return memberMcp(req,res,req.zgMcp)
  }
  const actor=accounts.session(req)
  if(req.headers['x-zg-account']&&actor&&req.headers['x-zg-account']!==actor.id)return json(409,{error:'登录账号已切换，请刷新页面。'})
  if(url.startsWith('/api/devices/'))return devices(req,res,actor,auth,json,accounts)
  if(url==='/devices')return html(actor?readFileSync(new URL('./devices.html',import.meta.url)):page)

  if(url==='/api/me'&&req.method==='GET')return json(200,accounts.info(actor))
  if(url==='/api/account'||url==='/api/users'){
   if(!post)return json(403,{error:'来源无效'})
   const body=await bodyOf(req,4096)
   if(url==='/api/users')return accounts.manage(actor,body,json)
   return accounts.account(req,res,actor,body,json)
  }
  if(req.method==='GET'&&['/','/index.html','/login','/register','/account','/admin'].includes(url)){
   if(!actor||url==='/register'||url==='/login')return html(page)
   if(url==='/admin'&&actor.role!=='admin')return json(403,{error:'仅管理员可访问。'})
   if(url==='/account'||url==='/admin')return html(accountPage)
   const info=accounts.info(actor)
   return html(home.replace('<head>','<head><meta name="zg-account" content="'+actor.id+'"><meta name="zg-pending" content="'+(info.pending||0)+'"><script>'+scopeScript+'</script>'))
  }
  if(!actor){
   if(req.headers['sec-fetch-mode']==='navigate'){res.writeHead(302,{Location:'/'});return res.end()}
   return json(401,{error:'请重新登录'})
  }
  if(url==='/studio-assistant.js')return type('text/javascript; charset=utf-8',ui)
  if(actor.role==='member'){
   if(url.startsWith('/api/'))return forwardMember(actor,req,res,json)
   if(req.method!=='GET'&&req.method!=='HEAD')return json(403,{error:'请求无效。'})
   if(!/^\/(?:assets|brand|type-ofl|hdri|previews|material-catalog|textures|showcase|group|examples)\//.test(url)&&!['/studio-bridge.js','/lan-uuid.js','/favicon.ico','/LICENSE.txt','/THIRD-PARTY-NOTICES.txt'].includes(url))return json(404,{error:'页面不存在。'})
   return next()
  }
 }
 if(url==='/api/member-mcp'){
  if(!worker||!req.headers['x-zg-mcp-origin']||req.method!=='POST')return json(403,{error:'请先配对 MCP 设备。'})
  return memberMcp(req,res,req.headers['x-zg-mcp-origin'])
 }
 if(url==='/api/model-source'){
  if(!worker||!post)return json(403,{error:'仅成员可切换服务'})
  return json(200,chooseModels(await bodyOf(req,4096)))
 }
 if(url==='/api/renders'&&req.method==='GET')return readRenders(req,res,json)
 if(url==='/api/save-render'){
  if(req.method!=='POST'||req.headers.origin!=='http://'+req.headers.host)return json(403,{error:'来源无效'})
  return saveRender(req,json)
 }
 if(url.startsWith('/api/blender/'))return json(400,{error:'请在「本机连接」中选择 Blender。'})
 if(url==='/api/studio-assistant'){
  if(!post)return json(403,{error:'来源无效'})
  const data=await bodyOf(req,24000000)
  if(!['detect','catalog','validateBox','configure','models60','vision60','test','testImage','smart','three','create','edit','stop','brief','history','confirm','resume','redraw','materials','director60','viewShots'].includes(data.action))return json(400,{error:'此功能需要桌面版'})
  res.writeHead(200,{'Content-Type':'application/x-ndjson','Cache-Control':'no-store'})
  await webRequest({...data,provider:'API'},value=>res.write(JSON.stringify(value)+'\n'));return res.end()
 }
 if(url==='/api/studio-media')return mediaRequest(req,res,json)
 next()
}
export default (req,res,next)=>handle(req,res,next).catch(()=>{if(!res.headersSent)res.writeHead(400);res.end('{"error":"请求失败，请检查输入或存储权限"}')})
