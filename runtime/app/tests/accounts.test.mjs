import {test} from 'node:test'
import {createServer} from 'node:http'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdtemp,rm,readFile,stat} from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import {fileURLToPath} from 'node:url'
import {once} from 'node:events'
const runtime=fileURLToPath(new URL('../../',import.meta.url))

test('registration, approval, persistence and separate workspaces', {timeout:70000},async t=>{
 const tmp=await mkdtemp(path.join(os.tmpdir(),'zg-users-'))
 let server,origin
 const start=async()=>{
  server=spawn(process.execPath,['web-server.mjs'],{cwd:runtime,env:{...process.env,ZERO_G_MEMBER_PROCESS:'',ZERO_G_CONTAINER_MCP:'0',ZERO_G_INITIAL_PASSWORD:'initial-demo',ZERO_G_HOST:'127.0.0.1',OPENBOX3D_PORT:'0',OPENBOX3D_DATA_DIR:path.join(tmp,'Projects')},stdio:['ignore','pipe','inherit','ipc']})
  const timer=setTimeout(()=>server.kill(),20000)
  try{
   for await(const buf of server.stdout){
    const m=buf.toString().match(/OpenBox3D: (http:\/\/127\.0\.0\.1:\d+)/)
    if(m){origin=m[1];return}
   }
   throw Error('test service unavailable')
  }finally{clearTimeout(timer)}
 }
 const stop=async()=>{
  if(server.exitCode!==null||server.signalCode)return
  const exited=once(server,'exit')
  if(server.connected)server.disconnect()
  else server.kill()
  await exited
 }
 t.after(async()=>{await stop();await rm(tmp,{recursive:true,force:true})})
 function client(){
  let cookie=''
  return async(url,data,status=200,extra={})=>{
   const method=data===undefined?'GET':'POST'
   const r=await fetch(origin+url,{method,headers:{origin,cookie,'Content-Type':'application/json',...extra},body:data===undefined?undefined:Buffer.isBuffer(data)?data:JSON.stringify(data)})
   if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
   const raw=await r.text()
   assert.equal(r.status,status,url+' '+raw.slice(0,110))
   const type=r.headers.get('content-type')||''
   if(type.includes('ndjson'))return JSON.parse(raw.trim().split('\n').at(-1))
   return type.includes('json')?JSON.parse(raw):raw
  }
 }
 await start()
 const admin=client(),a=client(),b=client(),acc='/api/account',users='/api/users',media='/api/studio-media'
 const root={user:'admin',password:'owner-demo'}
 const alice={user:'designer',password:'alpha-demo'},bob={user:'设计二组',password:'bravo-demo'}
 await admin(acc,{user:'admin',password:'initial-demo',change:true,newPassword:root.password})
 await a(acc,{...alice,action:'register'},201)
 await b(acc,{...bob,action:'register'},201)
 await a(acc,alice,403)
 await a(users,{action:'list'},403)
 const db=await admin(users,{action:'list'})
 assert.equal(db.users.length,2)
 assert.ok(db.users.every(u=>!u.directory&&!u.credential))
 for(const {id} of db.users)await admin(users,{action:'approve',id})
 await a(acc,alice);await b(acc,bob)
 await a('/api/projects',undefined,409,{'X-ZG-Account':'admin'})
 const denied=client()
 await denied(acc,{user:'other',password:'test-demo',action:'register'},201)
 const pending=(await admin(users,{action:'list'})).users.find(u=>u.user==='other')
 await admin(users,{action:'reject',id:pending.id})
 await denied(acc,{user:'other',password:'test-demo'},401)
 await a(users,{action:'list'},403)
 await a('/admin',undefined,403)
 const profile=await a('/api/me')
 assert.equal(profile.role,'member')
 await stat(path.join(tmp,'Users',profile.directory,'Projects'))
 const png=await readFile(path.join(runtime,'dist/local/brand/zero.png'))
 await a(media+'?op=upload&name=alice',png,200,{'Content-Type':'image/png'})
 assert.equal((await a(media)).items.length,1)
 assert.equal((await b(media)).items.length,0)
 assert.equal((await admin(media)).items.length,0)
 const assistant='/api/studio-assistant'
 const provider=createServer((req,res)=>{
  req.resume()
  const design={brand:'Sample',product:'Tea',structure:'rte',mm:[80,40,120],
   concepts:['Minimal','Expressive','Editorial'].map(name=>({name,direction:name}))}
  res.writeHead(200,{'content-type':'application/json'})
  res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(design)}}]}))
 })
 provider.listen(0,'127.0.0.1')
 await once(provider,'listening')
 t.after(()=>provider.close())
 const url='http://127.0.0.1:'+provider.address().port+'/v1'
 await a(assistant,{action:'configure',chat:{url,model:'test',key:'dummy'},engine:'auto'})
 assert.equal((await a(assistant,{action:'detect'})).config.chat.saved,true)
 assert.equal((await b(assistant,{action:'detect'})).config.chat.saved,false)
 assert.equal((await admin(assistant,{action:'detect'})).config.chat.saved,false)
 await t.test('three editable designs and their history belong to the requesting member',async()=>{
  const batch=await a(assistant,{action:'three',prompt:'Tea 80 × 40 × 120 mm',generateArt:false})
  assert.equal(batch.results?.length,3,batch.error)
  assert.equal(new Set(batch.results.map(p=>p.id)).size,3)
  for(const item of batch.results){
   const doc=await a('/api/projects/'+item.id)
   assert.ok(doc.project.design.layers.length>0)
   assert.equal(doc.revision,item.revision)
  }
  assert.equal((await a(assistant,{action:'history'})).jobs[0].id,batch.id)
  for(const other of [admin,b]){
   assert.equal((await other('/api/projects')).projects.length,0)
   assert.equal((await other(assistant,{action:'history'})).jobs.length,0)
  }
 })
 const identity=await a('/api/agent')
 assert.notEqual(identity.libraryId,(await b('/api/agent')).libraryId)
 assert.notEqual(identity.libraryId,(await admin('/api/agent')).libraryId)
 await admin(users,{action:'disable',id:profile.id})
 await a('/api/projects',undefined,401)
 await a(acc,alice,403)
 await admin(users,{action:'enable',id:profile.id})
 await admin(users,{action:'registration',enabled:false})
 await client()(acc,{user:'newUser',password:'test-demo',action:'register'},403)
 await stop();await start()
 await admin(acc,root)
 await a(acc,alice)
 assert.equal((await a(media)).items.length,1)
 assert.equal((await a('/api/agent')).libraryId,identity.libraryId)
 assert.equal((await admin(users,{action:'list'})).registration,false)
 await a(acc,{...alice,change:true,newPassword:'short-demo'})
 await a(acc,{logout:true})
 await a(acc,alice,401)
 await a(acc,{...alice,password:'short-demo'})
})
