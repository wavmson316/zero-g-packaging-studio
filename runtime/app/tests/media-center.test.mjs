import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

test('library imports, labels and makes independent transparent and enlarged copies',async t=>{
 const folder=await fs.mkdtemp(path.join(os.tmpdir(),'studio-media-'))
 t.after(async()=>fs.rm(folder,{recursive:true,force:true}))
 process.env.ZERO_G_WEB='1'
 process.env.OPENBOX3D_DATA_DIR=path.join(folder,'Projects')
 const {material}=await import('../../library.mjs')
 const source=await sharp({create:{width:50,height:50,channels:3,background:'#ffffff'}}).composite([{input:{create:{width:20,height:20,channels:3,background:'#213548'}}}]).png().toBuffer()
 const original=await material('upload',{name:'蓝方块',source})
 await material('label',{id:original.id,category:'自定分类',name:'包装标志'})
 const cut=await material('cut',{id:original.id})
 assert.equal(cut.category,'自定分类')
 const pixels=await sharp(cut.path).raw().toBuffer()
 assert.equal(pixels[3],0)
 assert.equal(pixels[4*(25*50+25)+3],255)
 for(const factor of [2,4]){
  const copy=await material('scale',{id:cut.id,factor})
  assert.equal(copy.width,50*factor)
  assert.equal(copy.height,50*factor)
 }
 const list=await material('list')
 assert.equal(list.items.length,4)
 assert.equal(list.items.find(m=>m.id===original.id).name,'包装标志')
 assert.equal((await sharp(original.path).stats()).isOpaque,true)
})
