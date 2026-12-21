import fs from 'node:fs'
import path from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'
const runtime=path.dirname(fileURLToPath(import.meta.url))
const file=path.join(runtime,'..','Data','Assistant','blender.json')
const initial=process.env.BLENDER_PATH
let manual='',choices=[]
try{manual=JSON.parse(fs.readFileSync(file,'utf8')).path||''}catch{}
function valid(f){
 try{return typeof f==='string'&&/^[A-Za-z]:[\\/]/.test(f)&&path.basename(f).toLowerCase()==='blender.exe'&&fs.statSync(f).isFile()}catch{return false}
}
const run=async mode=>(await promisify(execFile)(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-STA','-NoProfile','-File',path.join(runtime,'blender-find.ps1'),mode],{windowsHide:true,timeout:mode==='pick'?120000:8000})).stdout.trim()
export async function blenderSettings({mode,path:value}){
 let picked=''
 if(mode==='scan'){
  const list=(await run('scan').catch(()=>'')).split(/\r?\n/)
  choices=[...new Set([initial,...list].filter(valid))].sort((a,b)=>b.localeCompare(a,undefined,{numeric:true}))
 }
 if(mode==='pick')picked=await run(mode)
 if(mode==='auto'||mode==='save'){
  const p=mode==='auto'?'':String(value||'').trim().replace(/^"|"$/g,'')
  if(mode==='save'&&!valid(p))throw Error('请选择本机有效的 blender.exe。')
  fs.mkdirSync(path.dirname(file),{recursive:true})
  fs.writeFileSync(file,JSON.stringify({path:p}))
  manual=p
 }
 const active=valid(manual)?manual:valid(initial)?initial:choices.find(valid)
 if(active)process.env.BLENDER_PATH=active
 else delete process.env.BLENDER_PATH
 return {choices,path:active||'',picked,manual:!!manual&&manual===active,missing:!!manual&&!valid(manual)}
}
