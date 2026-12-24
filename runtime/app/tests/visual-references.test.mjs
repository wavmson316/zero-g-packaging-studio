import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile,stat} from 'node:fs/promises'
import sharp from 'sharp'
import {withVisualReferences} from '../../visual-references.mjs'

const frame='data:image/jpeg;base64,'+(await sharp({create:{width:8,height:8,channels:3,background:'#557755'}}).jpeg().toBuffer()).toString('base64')
const image={type:'image',frames:[frame]}
const video={type:'video',frames:Array(4).fill(frame)}
test('reference pictures and ordered video samples last for one request',async()=>{
 let paths
 await withVisualReferences([image,video],async(files,guide)=>{
  paths=files
  assert.equal(files.length,5)
  assert.match(guide,/frames 2-5/)
  assert.match(guide,/no audio/)
  assert.equal((await sharp(await readFile(files[0])).metadata()).format,'jpeg')
 })
 for(const file of paths)await assert.rejects(stat(file),{code:'ENOENT'})
})
test('provider rejection clears temporary pictures',async()=>{
 let file
 await assert.rejects(withVisualReferences([image],async([f])=>{file=f;throw Error('rejected')}),/rejected/)
 await assert.rejects(stat(file),{code:'ENOENT'})
})
test('reject invalid media and oversized batches before model invocation',async()=>{
 let invoked=false
 for(const items of [[video,video,image],[{type:'video',frames:[frame]}],[{type:'image',frames:['file:///etc/invalid']}],[{type:'image',frames:['data:image/jpeg;base64,AAAA']}],Array(7).fill(image)]){
  await assert.rejects(withVisualReferences(items,()=>{invoked=true}))
 }
 assert.equal(invoked,false)
})
