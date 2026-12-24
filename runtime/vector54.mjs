import {dirname as dataParent} from 'node:path'
const studioData=root=>process.env.ZERO_G_WEB==='1'?dataParent(process.env.OPENBOX3D_DATA_DIR):join(root,'Data')
import {pathToFileURL} from 'node:url'
import {vector58} from './brand58.mjs'
import fs from 'node:fs'
import {join,resolve} from 'node:path'
import {randomUUID} from 'node:crypto'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import sharp from 'sharp'
import {geometryOf} from './app/src/agent/design.js'
import {bboxOf} from './app/src/design/layers.js'
import {readAssetBytes} from './app/server/asset-api.mjs'
import {DATA_DIR} from './app/server/paths.mjs'
import {connectAgent,AGENT_VERSION} from './app/server/agent-client.mjs'
const xml=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const num=n=>{if(!Number.isFinite(n))throw Error('图层坐标无效');return n}
export async function vector(doc,root,format,preview){
 const g=geometryOf(doc),[X,Y,R,B]=g.sbb,w=R-X,h=B-Y
 const dir=preview?null:join(studioData(root),'Studio','Exports',new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID().slice(0,6))
 if(dir)fs.mkdirSync(dir,{recursive:true})
 let defs='<clipPath id="sheet"><path clip-rule="evenodd" d="'+xml(g.fillPath+' '+(g.holePath||''))+'"/></clipPath>',body='',count=0
 const fonts=new Set()
 for(const [i,l] of doc.design.layers.entries()){
  if(l.visible===false||l.finishLink)continue
  const [x,y,W,H]=bboxOf(l),cx=num(x+W/2),cy=num(y+H/2),color=/^#[\da-f]{6}$/i.test(l.color)?l.color:'#222222'
  const panel=g.panels.find(p=>p.panelId===l.panelId)
  const clip=(id,path)=>{defs+='<clipPath id="'+id+'">'+path+'</clipPath>';return ' clip-path="url(#'+id+')"'}
  const role=l.name==='V59 / Hero'?'hero':l.name?.startsWith('Paper57 /')?'paper':l.name?.startsWith('Vector58 /')?'brand':l.kind==='text'?'text':l.name?.match(/^Scene59 \/ (Sky|Distance|Detail|Repeat)$/)?.[1]||'other'
  body+='<g data-part="'+role+'"'+(panel?clip('p'+i,'<polygon points="'+panel.pts.map(p=>p.map(num).join(',')).join(' ')+'"/>'):'')+'><g opacity="'+num(l.opacity??1)+'" transform="rotate('+num(l.rot||0)+' '+cx+' '+cy+') translate('+cx+' '+cy+') scale('+num(l.scaleX??1)+' '+num(l.scaleY??1)+') translate('+(-cx)+' '+(-cy)+')" fill="'+color+'">'
  if(l.kind==='text'){
   fonts.add(l.font);count++
   for(const [j,line] of l.content.split('\n').entries())body+='<text font-style="'+(l.italic62?'italic':'normal')+'" x="'+num(l.x)+'" y="'+num(l.y+j*l.size*(l.leading62||1.25))+'" font-family="'+xml(l.font)+'" font-size="'+num(l.size)+'" font-weight="'+num(+l.weight||400)+'" text-anchor="middle">'+xml(line)+'</text>'
  }else if(l.kind==='shape')body+='<rect x="'+x+'" y="'+y+'" width="'+W+'" height="'+H+'"/>'
  else if(l.kind==='image'){
   const key=new URL(l.imgSrc,'http://localhost').searchParams.get('key')
   const b=l.imgSrc.startsWith('data:image/')?Buffer.from(l.imgSrc.split(',')[1],'base64'):await readAssetBytes(DATA_DIR,key)
   const master=vector58(root,b)
   if(master){
    const [u,v,cw,ch]=(l.crop||[0,0,1,1]).map(num)
    body+='<g data-master="vector58"'+clip('c'+i,'<rect x="'+x+'" y="'+y+'" width="'+W+'" height="'+H+'"/>')+'><g transform="translate('+(x-u*W/cw)+' '+(y-v*H/ch)+') scale('+W/cw/master.w+' '+H/ch/master.h+')">'+master.body+'</g></g></g></g>'
    continue
   }
   const png=await sharp(b).png().toBuffer()
   const [u,v,cw,ch]=(l.crop||[0,0,1,1]).map(num)
   body+='<g'+clip('c'+i,'<rect x="'+x+'" y="'+y+'" width="'+W+'" height="'+H+'"/>')+'><image preserveAspectRatio="none" x="'+(x-u*W/cw)+'" y="'+(y-v*H/ch)+'" width="'+W/cw+'" height="'+H/ch+'" xlink:href="data:image/png;base64,'+png.toString('base64')+'"/></g>'
  }else throw Error('当前仅支持文字、色块和图片图层。')
  body+='</g></g>'
 }
 const svg='<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+w+'mm" height="'+h+'mm" viewBox="'+[X,Y,w,h].join(' ')+'"><defs>'+defs+'</defs><g clip-path="url(#sheet)">'+body+'</g></svg>'
 if(preview){
  const keys={hero:'主体插画',Distance:'远景',Detail:'装饰',Repeat:'品牌纹样',paper:'纸纹',Sky:'底色',brand:'字标与徽记',text:'文字',other:'其余图层'}
  const controls=Object.entries(keys).map(([id,label])=>'<label><input type="checkbox" checked value="'+id+'">'+label+'</label>').join('')
  const html='<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>包装设计实验室 · 分层校对</title><style>*{box-sizing:border-box}body{margin:0;background:#23262b;color:#f2f3ef;font:15px system-ui}header,nav{display:flex;align-items:center;flex-wrap:wrap;gap:18px;padding:18px 4%}header{justify-content:space-between;border-bottom:1px solid #45494c}strong{font-size:20px}label,button{cursor:pointer}input{accent-color:#cefa61}button{background:#cefa61;padding:10px 16px;border:0;border-radius:5px}main{margin:0 auto;max-width:94vw;text-align:center}svg{background:#e6e7e5;max-width:100%;height:74vh;width:auto}</style><header><strong>V5.9　分层校对</strong><span>开关仅影响预览，工程在软件中编辑</span><button>全部显示</button></header><nav>'+controls+'</nav><main>'+svg+'</main><script>const inputs=document.querySelectorAll("input");for(const input of inputs)input.onchange=()=>{for(const layer of document.querySelectorAll("[data-part]"))if(layer.dataset.part===input.value)layer.style.display=input.checked?"":"none"};document.querySelector("button").onclick=()=>{for(const input of inputs){input.checked=true;input.onchange()}}</script></html>'
  fs.writeFileSync(preview,html);return preview
 }
 fs.writeFileSync(join(dir,'Artwork.svg'),svg)
 fs.writeFileSync(join(dir,'Fonts.txt'),[...fonts].join('\r\n'))
 const catalog=JSON.parse(fs.readFileSync(join(root,'Agent','fonts.json'),'utf8'))
 for(const f of catalog.filter(f=>fonts.has(f.label))){
  const sub=f.file.replace('fonts/OFL','type-ofl')
  const src=join(root,'runtime/dist/local',sub)
  const license=join(src,'..','OFL.txt')
  if(fs.existsSync(src)&&fs.existsSync(license)){
   const dest=join(dir,'Fonts',sub.split('/').at(-2))
   fs.mkdirSync(dest,{recursive:true})
   fs.copyFileSync(src,join(dest,sub.split('/').at(-1)))
   fs.copyFileSync(license,join(dest,'OFL.txt'))
  }
 }
 const ext=format==='ai'?'ai':'pdf'
 if(ext==='ai'){
  const js='(function(){var old=app.userInteractionLevel,d;try{app.userInteractionLevel=UserInteractionLevel.DONTDISPLAYALERTS;d=app.open(new File('+JSON.stringify(join(dir,'Artwork.svg'))+'));if(d.textFrames.length<'+count+')throw Error("text lost");d.saveAs(new File('+JSON.stringify(join(dir,'Artwork.ai'))+'),new IllustratorSaveOptions());return d.textFrames.length.toString()}finally{if(d)d.close(SaveOptions.DONOTSAVECHANGES);app.userInteractionLevel=old}})()'
  const ps='$ErrorActionPreference="Stop";$a=New-Object -ComObject Illustrator.Application;$a.DoJavaScript([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String("'+Buffer.from(js).toString('base64')+'")))'
  await promisify(execFile)(join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-Command',ps],{windowsHide:true,timeout:100000})
 }else{
  const edge=[process.env['ProgramFiles(x86)'],process.env.ProgramFiles,process.env.LOCALAPPDATA].filter(Boolean).map(p=>join(p,'Microsoft/Edge/Application/msedge.exe')).find(f=>fs.existsSync(f))
  if(!edge)throw Error('未找到 Edge，已保留 SVG。')

  let css=''
  for(const f of catalog.filter(f=>fonts.has(f.label))){
   const path=join(root,'runtime/dist/local',f.file.replace('fonts/OFL','type-ofl'))
   if(fs.existsSync(path))css+='@font-face{font-family:"'+f.label+'";src:url(data:font/ttf;base64,'+fs.readFileSync(path).toString('base64')+')}'
  }
  const html=join(dir,'print.html')
  fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>'+css+'@page{size:'+w+'mm '+h+'mm;margin:0}body{margin:0}svg{display:block;width:100vw;height:100vh}</style>'+svg)
  try{const res=await promisify(execFile)(edge,['--headless','--no-first-run','--disable-extensions','--disable-background-networking','--user-data-dir='+join(studioData(root),'PrintProfile'),'--no-pdf-header-footer','--print-to-pdf='+join(dir,'Artwork.pdf'),pathToFileURL(html).href],{windowsHide:true,timeout:60000});const pdf=join(dir,'Artwork.pdf')
   for(let n=0;n<200;n++){
    if(fs.existsSync(pdf)&&fs.readFileSync(pdf).subarray(-32).includes('%%EOF'))break
    await new Promise(r=>setTimeout(r,150))
   }
   if(!fs.existsSync(pdf)||!fs.readFileSync(pdf).subarray(-32).includes('%%EOF'))throw Error('Edge 未完成 PDF 写入，SVG 已保留')}finally{if(fs.existsSync(join(dir,'Artwork.pdf')))fs.unlinkSync(html)}
 }
 if(!fs.statSync(join(dir,'Artwork.'+ext)).size)throw Error('空文件')
 return dir
}
export async function exportSaved(req,root){
 const agent=await connectAgent({pluginVersion:AGENT_VERSION})
 const ctx=(await agent.run('context')).sessions.filter(s=>s.projectId===req.projectId)
 if(ctx.some(s=>s.dirty||s.saving))throw Error('请先保存当前工程。')
 const {project}=await agent.run('get',{id:req.projectId})
 let dir
 try{dir=await vector(project,root,req.format)}catch(err){
  if(err.cmd||err.killed)throw Error(req.format==='ai'?'Illustrator 未完成另存，请检查安装、字体和弹窗。SVG 保留在方案目录的 Exports。':'Edge 导出失败，请检查浏览器。SVG 已保留。')
  throw err
 }
 execFile('explorer.exe',[dir],{windowsHide:true})
 return {message:'已导出 '+dir+'，请核对字体及图片裁切。'}
}

