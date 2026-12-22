import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto'
import {existsSync,readFileSync,writeFileSync,renameSync,mkdirSync} from 'node:fs'
import path from 'node:path'
import {webRequest} from '../../assistant.mjs'
import {internalToken} from './web-token.mjs'

const dir=path.join(path.dirname(process.env.OPENBOX3D_DATA_DIR),'Account')
mkdirSync(dir,{recursive:true,mode:0o700})
const file=path.join(dir,'admin.json')
const random=()=>randomBytes(32).toString('hex')
function credential(password){
  const salt=random()
  return {salt,hash:scryptSync(password,salt,32).toString('hex')}
}
let account=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):credential(process.env.ZERO_G_INITIAL_PASSWORD||process.env.ZERO_G_WEB_PASSWORD||'admin')
const sessions=new Map(), attempts=new Map()
function check(password){return timingSafeEqual(scryptSync(password,account.salt,32),Buffer.from(account.hash,'hex'))}
const page=readFileSync(new URL('./web-login.html',import.meta.url))
const home=readFileSync(new URL('../../dist/local/index.html',import.meta.url),'utf8').replace('<script type="module"','<script defer src="/studio-bridge.js"></script><script defer src="/studio-assistant.js"></script><script type="module"')
const ui=readFileSync(new URL('../../assistant-ui.js',import.meta.url),'utf8').split(';if(window.top===window&&location.origin===')[0]
  .replace(" || location.origin!=='http://127.0.0.1:58176'",'')
  .replaceAll('window.chrome.webview','window.studioBridge')
  .replace('密钥由当前 Windows 账户加密保存。','密钥保存在 NAS 私有配置目录。')
  .replace('正在加密保存','正在保存').replace('其他 Windows 账户的密钥无法使用','无法读取 NAS 配置')
  .replace('点击设备授权查看机器码或输入激活码。','局域网版 · 请在模型与中转站配置 API。')
  .replace("license63.id='zgLicense63'","license63.hidden=true")
  .replace("['常规','模型与中转站','Blender']","['常规','模型与中转站']")
async function handle(req,res,next){
  const url=req.url.split('?')[0]
  if(req.socket.remoteAddress==='127.0.0.1'&&req.headers['x-studio-internal']===internalToken&&url.startsWith('/api/'))return next()
  const id=req.headers.cookie?.match(/(?:^|;\s*)zg_session=([a-f0-9]{64})(?:;|$)/)?.[1]
  const signed=sessions.get(id)>Date.now()
  const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))}
  if(req.method==='GET'&&((!signed&&url==='/')||url==='/account')){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY'});return res.end(page)
  }
  if(url==='/api/account' || url==='/api/studio-assistant'){
    if(req.method!=='POST'||req.headers.origin!==`http://${req.headers.host}`||req.headers['content-type']!=='application/json')return json(403,{error:'来源无效'})
    if(url==='/api/studio-assistant'&&!signed)return json(401,{error:'请重新登录'})
    let size=0,chunks=[]
    for await(const chunk of req){size+=chunk.length;if(size>(url==='/api/account'?4096:24000000))return json(413,{error:'请求过大'});chunks.push(chunk)}
    const data=JSON.parse(Buffer.concat(chunks).toString())
    if(url==='/api/account'){
      if(data.logout){sessions.delete(id);res.setHeader('Set-Cookie','zg_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict');return json(200,{})}
      const ip=req.socket.remoteAddress, now=Date.now()
      for(const [key,value] of attempts)if(value.until<now)attempts.delete(key)
      const counter=attempts.get(ip)||{until:now+60000,n:0}
      if(counter.n>=10)return json(429,{error:'请稍后再试'})
      if(data.user!=='admin'||typeof data.password!=='string'||!check(data.password)){counter.n++;attempts.set(ip,counter);return json(401,{error:'账号或密码不正确'})}
      attempts.delete(ip)
      if(!existsSync(file)||data.change){
        if(!data.change)return json(200,{reset:true})
        if(typeof data.newPassword!=='string'||[...data.newPassword.trim()].length<5||data.newPassword==='admin'||data.newPassword===data.password)return json(400,{error:'请使用不同的新密码，至少 5 位，不能为 admin'})
        const updated=credential(data.newPassword)
        writeFileSync(file+'.new',JSON.stringify(updated),{mode:0o600});renameSync(file+'.new',file);account=updated;sessions.clear()
      }
      for(const [key,until] of sessions)if(until<now)sessions.delete(key)
      const token=random();sessions.set(token,now+43200000)
      res.setHeader('Set-Cookie',`zg_session=${token}; Path=/; Max-Age=43200; HttpOnly; SameSite=Strict`);return json(200,{ok:true})
    }
    if(!['detect','catalog','validateBox','configure','models60','vision60','test','testImage','smart','create','edit','stop','brief','history','confirm','resume','redraw','materials','director60','viewShots'].includes(data.action))return json(400,{error:'此功能需要桌面版'})
    res.writeHead(200,{'Content-Type':'application/x-ndjson','Cache-Control':'no-store'})
    await webRequest({...data,provider:'API'},value=>res.write(JSON.stringify(value)+'\n'));return res.end()
  }
  if(!signed){if(req.headers['sec-fetch-mode']==='navigate'){res.writeHead(302,{Location:'/'});return res.end()}return json(401,{error:'请登录'})}
  if(url==='/'||url==='/index.html'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(home)}
  if(url==='/studio-assistant.js'){res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});return res.end(ui)}
  next()
}
export default (req,res,next)=>handle(req,res,next).catch(()=>{if(!res.headersSent)res.writeHead(400);res.end('{"error":"请求失败，请检查输入或存储权限"}')})
