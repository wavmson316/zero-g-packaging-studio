import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {mkdtemp,rm,readFile,readdir,writeFile} from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'

test('member devices use shared models but never share projects, render output or provider settings',{timeout:90000},async t=>{
 const base=await mkdtemp(path.join(os.tmpdir(),'zg-devices-')),runtime=fileURLToPath(new URL('../../',import.meta.url))
 const env={...process.env,ZERO_G_WEB:'1',ZERO_G_HOST:'127.0.0.1',OPENBOX3D_PORT:'0',OPENBOX3D_DATA_DIR:path.join(base,'Projects'),ZERO_G_CONTAINER_MCP:'0',ZERO_G_MEMBER_PROCESS:'',ZERO_G_INITIAL_PASSWORD:'initial-test'}
 const proc=spawn(process.execPath,['web-server.mjs'],{env,cwd:runtime,stdio:['ignore','pipe','inherit','ipc']})
 const clients=[]
 const provider=createServer(async(req,res)=>{
  const chunks=[]
  for await(const raw of req)chunks.push(raw)
  const data=JSON.parse(Buffer.concat(chunks))
  if(req.headers.authorization!=='Bearer private-fixture-value'){res.writeHead(401);return res.end()}
  if(req.url.endsWith('/images/generations')){
   const bytes=await readFile(path.join(runtime,'dist/local/brand/zero.png'))
   return res.end(JSON.stringify({data:[{b64_json:bytes.toString('base64')}]}))
  }
  const design={brand:'Studio',product:'Tea',structure:'rte',mm:[80,40,120],concepts:['One','Two','Three'].map(name=>({name,direction:name}))}
  res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(design)}}]}))
 })
 t.after(async()=>{
  for(const client of clients)await client.close().catch(()=>{})
  provider.close()
  if(proc.connected){const ended=once(proc,'exit');proc.disconnect();await ended}
  await rm(base,{recursive:true,force:true,maxRetries:4})
 })
 provider.listen(0,'127.0.0.1');await once(provider,'listening')
 const url='http://127.0.0.1:'+provider.address().port+'/v1'
 let origin
 for await(const chunk of proc.stdout){
  const m=chunk.toString().match(/OpenBox3D: (http:\/\/127\.0\.0\.1:\d+)/)
  if(m){origin=m[1];break}
 }
 function browser(){
  let cookie=''
  return async(route,body,status=200)=>{
   const r=await fetch(origin+route,{headers:{origin,cookie,'Content-Type':'application/json'},method:body?'POST':'GET',body:Buffer.isBuffer(body)?body:body?JSON.stringify(body):undefined})
   if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
   assert.equal(r.status,status,route)
   if(route==='/api/devices/mac')return Buffer.from(await r.arrayBuffer())
   if(route==='/api/devices/helper'||route==='/api/devices/launcher')return r.text()
   return JSON.parse((await r.text()).trim().split('\n').at(-1))
  }
 }
 const admin=browser(),alice=browser(),bob=browser()
 const ai='/api/studio-assistant',acc='/api/account'
 await admin(acc,{user:'admin',password:'initial-test',change:true,newPassword:'admin-test'})
 const shared={url,key:'private-fixture-value',model:'text-one'}
 const settings={action:'configure',engine:'images',chat:shared,image:{...shared,model:'art-1'},vision:{enabled:true,model:'vision-one'}}
 assert.ok((await admin(ai,settings)).savedConfig)
 for(const [client,user] of [[alice,'artist-a'],[bob,'artist-b']]){
  const data={user,password:'studio-test'}
  await client(acc,{...data,action:'register'},201)
  const row=(await admin('/api/users',{action:'list'})).users.find(x=>x.user===user)
  await admin('/api/users',{action:'approve',id:row.id})
  await client(acc,data)
 }
 const cfg=(await alice(ai,{action:'detect'})).config
 assert.equal(cfg.chat.model,'text-one')
 assert.equal(cfg.vision.model,'vision-one')
 assert.equal(cfg.image.model,'art-1')
 assert.equal(cfg.personal.chat.saved,false)
 assert.ok(!JSON.stringify(cfg).includes('private-fixture-value')&&!JSON.stringify(cfg).includes(url))
 await admin(ai,{...settings,chat:{...shared,model:'text-two'}})
 assert.equal((await alice(ai,{action:'detect'})).config.chat.model,'text-two')
 await bob(ai,{action:'configure',chat:{url,model:'private-b',key:'member-fixture'}})
 await bob('/api/model-source',{chat:'personal',image:'shared'})
 assert.equal((await bob(ai,{action:'detect'})).config.chat.model,'private-b')
 const {code}=await alice('/api/devices/code',{})
 const paired=await browser()('/api/devices/pair',{code,name:'test-pc',profile:'sample'})
 const deviceRequest=(op,body)=>fetch(origin+'/api/devices/'+op,{
  method:'POST',headers:{Authorization:'Bearer '+paired.token,'Content-Type':'application/json'},body:JSON.stringify(body)
 })
 const devicePath='/api/devices/open?device='+paired.id
 const paths=['/Applications/Blender.app/Contents/MacOS/Blender']
 const model=Buffer.from('glTF-open-project')
 await deviceRequest('poll',{paths})
 await alice(devicePath,model,400)
 await deviceRequest('poll',{paths,open:true})
 await bob(devicePath,model,400)
 const delivery=alice(devicePath,model)
 let packet
 for(let i=0;i<25;i++){
  await new Promise(r=>setTimeout(r,40))
  packet=await deviceRequest('poll',{paths,open:true})
  if(packet.headers.has('x-job'))break
 }
 assert.equal(packet.headers.get('x-operation'),'open')
 assert.deepEqual(Buffer.from(await packet.arrayBuffer()),model)
 const job=packet.headers.get('x-job')
 assert.equal((await deviceRequest('finish?job='+job,{opened:true,animated:true})).status,200)
 assert.ok((await delivery).animation.available)
 assert.equal((await deviceRequest('finish?job='+job,{opened:true})).status,400)
 await browser()('/api/devices/pair',{code,name:'test-pc'},400)
 assert.equal((await bob('/api/devices/list')).devices.length,0)
 const helper=path.join(base,'zero-g-link.mjs')
 const source=await alice('/api/devices/helper')
 const launcher=await alice('/api/devices/launcher')
 await browser()('/api/devices/mac',undefined,401)
 const mac=await alice('/api/devices/mac')
 const command=mac.toString('utf8',512,512+parseInt(mac.toString('ascii',124,136),8))
 assert.equal(mac.toString('ascii',0,18),'ZeroG-Link.command')
 assert.equal(parseInt(mac.toString('ascii',100,108),8)&0o111,0o111)
 assert.ok(command.startsWith('#!/bin/bash\n'))
 assert.ok(command.includes('SERVER = '+JSON.stringify(origin)))
 assert.ok(command.includes('SCRIPTS = {"render_studio.py"'))
 assert.ok(!command.includes(paired.token)&&!command.includes(code))
 assert.equal(Buffer.from(launcher.trimEnd().split('\n').pop(),'base64').toString(),source)
 assert.ok(!launcher.includes(paired.token))
 await writeFile(helper,source)
 const dir=path.join(base,'.zero-g','devices')
 const fs=await import('node:fs/promises')
 await fs.mkdir(dir,{recursive:true})
 await writeFile(path.join(dir,'sample.json'),JSON.stringify({...paired,server:origin}))
 const mcp=new Client({name:'test',version:'1'})
 await mcp.connect(new StdioClientTransport({command:process.execPath,args:[helper,'mcp','sample'],env:{...process.env,USERPROFILE:base,HOME:base}}))
 clients.push(mcp)
 const call=async(name,args={})=>{
  const r=await mcp.callTool({name,arguments:args})
  if(r.isError)throw Error(r.content[0].text)
  return r.structuredContent
 }
 assert.equal((await call('studio_models')).chat,'text-two')
 const batch=await call('studio_three',{prompt:'three tea boxes'})
 assert.equal(batch.results.length,3)
 assert.equal((await call('box3d_projects')).projects.length,3)
 const artwork=await call('generate_image',{prompt:'test',transparent:false})
 assert.ok(artwork.id)
 assert.equal((await alice('/api/studio-media')).items.length,1)
 for(const other of [bob,admin]){
  assert.equal((await other('/api/projects')).projects.length,0)
  assert.equal((await other('/api/studio-media')).items.length,0)
 }
 const profile=await alice('/api/me')
 const userBase=path.join(base,'Users',profile.directory)
 const png=await readFile(path.join(runtime,'dist/local/brand/zero.png'))
 const {name}=await alice('/api/save-render',png)
 assert.match(name,/^Cycles-/)
 assert.equal((await alice('/api/renders')).names[0],name)
 assert.equal((await admin('/api/renders')).names.length,0)
 assert.equal((await bob('/api/renders')).names.length,0)
 assert.deepEqual(await readFile(path.join(userBase,'Renders',name)),png)
 assert.ok((await readdir(path.join(userBase,'Projects/projects'))).filter(p=>p.endsWith('.json')).length===3)
 assert.ok(!(await readdir(path.join(userBase,'Assistant'))).includes('providers.json'))
 await alice('/api/devices/revoke?device='+paired.id,{})
 await assert.rejects(call('box3d_projects'))
})
