import {revokeDevices} from './devices.mjs'
import {randomBytes, scrypt, timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {existsSync,mkdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs'
import path from 'node:path'
import {stopWorkspace} from './user-workspaces.mjs'

const derive=promisify(scrypt)
const data=path.dirname(process.env.OPENBOX3D_DATA_DIR)
const folder=path.join(data,'Account')
const adminFile=path.join(folder,'admin.json'),registry=path.join(folder,'users.json')
const options={recursive:true,mode:0o700}
const read=f=>JSON.parse(readFileSync(f,'utf8'))
function write(f,value){
 const temp=f+'.tmp'
 writeFileSync(temp,JSON.stringify(value,null,2),{mode:0o600})
 renameSync(temp,f)
}
const token=()=>randomBytes(32).toString('hex')
const makeCredential=async password=>{
 const salt=token()
 return {salt,hash:(await derive(password,salt,32)).toString('hex')}
}
const valid=p=>typeof p==='string'&&[...p.trim()].length>=5&&p.length<=200&&p!=='admin'
const loginName=s=>typeof s==='string'?s.trim().normalize('NFKC').toLowerCase():''
const validName=s=>/^[a-z0-9_\-\p{Script=Han}]{2,32}$/u.test(s)&&s!=='admin'
const sessions=new Map(),attempts=new Map()
const cookie='zg_session'
export function createAccounts(){
 mkdirSync(folder,options)
 let admin=existsSync(adminFile)?read(adminFile):null
 const db=existsSync(registry)?read(registry):{registration:true,users:[]}
 const find=name=>db.users.find(row=>row.user===name)
 const save=()=>{
  try{write(registry,db)}
  catch(error){
   const previous=existsSync(registry)?read(registry):{registration:true,users:[]}
   Object.assign(db,previous)
   throw error
  }
 }
 const registration=()=>!!admin&&db.registration
 function active(id){
  if(id==='admin'&&admin)return {user:'admin',id,role:'admin'}
  const row=db.users.find(u=>u.id===id&&u.state==='active')
  return row?{user:row.user,id,role:'member',directory:row.directory}:null
 }
 function invalidate(name){
  revokeDevices(name==='admin'?'admin':find(name).id)
  for(const [key,record] of sessions)if(record.user===name)sessions.delete(key)
 }
 function session(req){
  const key=req.headers.cookie?.match(/(?:^|;\s*)zg_session=([a-f0-9]{64})(?:;|$)/)?.[1]
  const record=sessions.get(key)
  if(!record||record.until<=Date.now()){sessions.delete(key);return null}
  if(record.user==='admin')return {user:'admin',id:'admin',role:'admin',key}
  const row=find(record.user)
  return row?.state==='active'?{user:row.user,id:row.id,role:'member',directory:row.directory,key}:null
 }
 function summary(){
  return {registration:registration(),users:db.users.map(({user,id,state,created,updated,directory})=>({user,id,state,created,updated,directory}))}
 }
 function manage(actor,body,json){
  if(actor?.role!=='admin')return json(403,{error:'仅管理员可操作。'})
  if(body.action==='list')return json(200,summary())
  if(body.action==='registration'&&typeof body.enabled==='boolean'){
   db.registration=body.enabled;save();return json(200,summary())
  }
  const row=db.users.find(u=>u.id===body.id)
  if(!row)return json(404,{error:'账号不存在，请刷新。'})
  const step={approve:['pending','active'],reject:['pending','rejected'],disable:['active','disabled'],enable:['disabled','active']}[body.action]
  if(!Array.isArray(step)||row.state!==step[0])return json(409,{error:'账号状态已经变化，请刷新。'})
  if(body.action==='approve'){
   const name=row.user+'-'+row.id.slice(0,8)
   const base=path.join(data,'Users',name)
   for(const dir of ['Projects','Materials','Assistant','Studio','MCP-Inbox','Renders'])mkdirSync(path.join(base,dir),options)
   row.directory=name
  }
  row.state=step[1];row.updated=Date.now()
  if(row.state==='rejected')delete row.credential
  if(row.state==='disabled'){invalidate(row.user);stopWorkspace(row.id)}
  save()
  return json(200,summary())
 }
 async function account(req,res,actor,body,json){
  if(body.logout){
   if(actor)sessions.delete(actor.key)
   res.setHeader('Set-Cookie',cookie+'=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict')
   return json(200,{ok:true})
  }
  const name=loginName(body.user),now=Date.now(),register=body.action==='register'
  const ip=(register?'register:':'login:')+req.socket.remoteAddress
  for(const [key,value] of attempts)if(value.until<=now)attempts.delete(key)
  const count=attempts.get(ip)||{until:now+60000,n:0}
  if(count.n>=10)return json(429,{error:'请求过于频繁，请稍后再试。'})
  count.n++;attempts.set(ip,count)
  if(register){
   if(!registration())return json(403,{error:'当前未开放注册。'})
   if(!validName(name))return json(400,{error:'账号限 2 至 32 个汉字、字母、数字、下划线或短横线，请勿使用 admin。'})
   if(!valid(body.password))return json(400,{error:'密码至少 5 位，且不能为 admin。'})
   const credential=await makeCredential(body.password)
   if(!registration())return json(403,{error:'当前未开放注册。'})
   if(find(name))return json(409,{error:'该账号已申请或已被使用。'})
   db.users.push({user:name,id:randomBytes(16).toString('hex'),credential,state:'pending',created:now})
   save()
   return json(201,{ok:true,pending:true})
  }
  const isAdmin=name==='admin',row=find(name)
  if(typeof body.password!=='string'||body.password.length>200)return json(400,{error:'请输入密码。'})
  const record=isAdmin?admin:row?.credential
  const initial=process.env.ZERO_G_INITIAL_PASSWORD||process.env.ZERO_G_WEB_PASSWORD||'admin'
  const matches=record?timingSafeEqual(await derive(body.password,record.salt,32),Buffer.from(record.hash,'hex')):isAdmin&&body.password===initial
  if(!matches||record!==(isAdmin?admin:find(name)?.credential))return json(401,{error:'账号或密码不正确。'})
  if(!isAdmin&&row.state!=='active')return json(403,{error:row.state==='pending'?'申请已提交，正在等待管理员批准。':'账号已停用，请联系管理员。'})
  attempts.delete(ip)
  if((isAdmin&&!admin)||body.change){
   if(!body.change)return json(200,{reset:true})
   if(actor&&actor.user!==name)return json(403,{error:'请先切换到对应账号。'})
   if(!valid(body.newPassword)||body.newPassword===body.password)return json(400,{error:'请使用不同的新密码，至少 5 位，不能为 admin。'})
   const credential=await makeCredential(body.newPassword)
   if(record!==(isAdmin?admin:find(name)?.credential)||(!isAdmin&&row.state!=='active'))return json(409,{error:'账号已变化，请重新登录。'})
   if(isAdmin){write(adminFile,credential);admin=credential}
   else{row.credential=credential;save()}
   invalidate(name)
  }
  if(actor)sessions.delete(actor.key)
  for(const [key,value] of sessions)if(value.until<now)sessions.delete(key)
  const key=token()
  sessions.set(key,{user:name,until:Date.now()+43200000})
  res.setHeader('Set-Cookie',cookie+'='+key+'; Path=/; Max-Age=43200; HttpOnly; SameSite=Strict')
  return json(200,{ok:true,id:isAdmin?'admin':row.id})
 }
 return {active,session,manage,account,registration,info:actor=>({registration:registration(),initialized:!!admin,
  user:actor?.user,role:actor?.role,id:actor?.id,directory:actor?.directory,
  pending:actor?.role==='admin'?db.users.filter(u=>u.state==='pending').length:undefined})}
}
