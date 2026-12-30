import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const T=require('three')
const Motion=require('../../desktop/motion/engine.js')
const createPlayer=require('../../desktop/motion/player.js')
const createTriggers=require('../../desktop/motion/triggers.js')
const PetFaces=require('../../desktop/rig/expressions.js')
const read=name=>fs.readFileSync(new URL('../../desktop/runtime/'+name,import.meta.url),'utf8')
const clips=new Function('Motion',read('clips.js')+';return clips')(Motion)
const defaults=JSON.parse(read('settings.json'))

test('desktop cadence, hold and retimed clip boundaries',()=>{
 assert.equal(clips.walk.step,32/60)
 assert.equal(clips.walk.duration,8*32/60)
 assert.equal(clips.seat.hold[1]-clips.seat.hold[0],4)
 for(const clip of [clips.flower,clips.seat]){
  assert.equal(clip.source(0),0)
  for(let i=1;i<=180;i++)assert(clip.source(clip.duration*i/180)>clip.source(clip.duration*(i-1)/180))
 }
})
async function simulate(config=defaults,backup){
 let t=0,queued
 const camera=new T.PerspectiveCamera(26,430/410,1,180)
 const rig={pos:()=>new T.Vector3(0,-.98,-42)}
 const win={innerWidth:396,innerHeight:377,devicePixelRatio:2,performance:{now:()=>t},Math,Number,document:{},Set,
  requestAnimationFrame:f=>{queued=f;return 1},cancelAnimationFrame:()=>{queued=null},
  initialize:async()=>({canvas:{addEventListener(){}},renderer:{},rig,camera,T}),makePetHitTest:()=>()=>true,
  desktopView:()=> (key,time,pitch,width,height,options)=>{win.frame={key,time,...options}},
  makeActions:()=>({}),PetFaces,motionMorphs:[],clips,Motion,createPlayer,createTriggers,defaultSettings:defaults}
 win.window=win
 const start=new Function('env','with(env){'+read('controller.js')+';return startPet}')(win)
 await start(null,config,backup,m=>win.result=m)
 return Object.assign(win,{advance(n){for(let i=0;i<n;i++){t+=1000/60;queued?.(t)}}})
}
test('normalized head input accepts a return stroke, not a pass or stale sample',async()=>{
 // Replay normalized samples. Native event delivery and pixel hit testing
 // are checked separately by each host.
 for(const [path,expected] of [
   [[[-1,0],[1,6],[-1,24]],true],
   [[[-1,0],[1,6]],false],
   [[[-1,0],[-1,30]],false],
   [[[-1,0],[1,6],[-1,50]],false],
   [[-1,-.5,0,.5,1,.5,0,-.5,-1].map(x=>[x,2]),true]
 ]){
   const w=await simulate()
   const h=w.petHead()
   let count=0
   for(const [x,wait] of path){
     w.advance(wait)
     if(w.petStroke(h.x+x*h.rx*.55,h.y))count++
   }
   assert.equal(count,expected?1:0)
   assert.equal(w.petStatus().id,expected?'D01b':'T02')
   w.advance(195)
   assert.equal(w.petStatus().id,'T02')
 }
})
test('each action blends with the same running idle clock at both ends',async()=>{
 const {items,shortcut}=(await simulate()).petControls
 for(const {id} of [...items,shortcut]){
   if(id==='blink')continue
   const w=await simulate()
   w.advance(68)
   w.petExpression('smirk')
   w.petBlink()
   w.advance(3)
   const phase=w.frame.breathTime
   w.petAction(id)
   w.advance(1)
   const clip=clips[w.frame.key]
   assert.equal(clip.id,id)
   assert(w.frame.blink>.9)
   const {weightAt}=Motion.transition(clip.duration,clip.hold)
   assert.equal(w.frame.weight,weightAt(w.frame.time))
   let n=1,last
   while(w.petStatus().id===id&&n<=Math.ceil(clip.duration*60)+1){
     if(clip.hold&&w.petHolding()&&w.frame.time>=clip.hold[0])w.petAction('T02')
     last=w.frame
     assert.equal(last.weight,weightAt(last.time))
     w.advance(1)
     n++
     assert(Math.abs(w.frame.breathTime-phase-n/60)<1e-8)
   }
   assert.equal(w.petStatus().id,'T02')
   assert(last.weight<=weightAt(clip.duration-1/60-1e-8))
   assert.equal(w.frame.weight,0)
   assert.equal(w.frame.faces.selected,'smirk')
 }
})
test('repeated blinks, interrupted walking and queued playback keep their progress',async()=>{
 const w=await simulate()
 w.petBlink()
 w.advance(4)
 w.petBlink()
 w.advance(1)
 assert(w.frame.blink>.99)
 w.petAction('W01')
 w.advance(60)
 w.petAction('T02')
 w.advance(9)
 const at=w.frame
 assert(at.weight>.5&&at.weight<.6)
 w.petPause(true)
 w.advance(600)
 w.petPause(false)
 w.petAction('T02')
 w.petAction('G02')
 w.advance(1)
 assert(w.frame.weight<at.weight)
 assert(Math.abs(w.frame.breathTime-at.breathTime-1/60)<1e-8)
 w.advance(10)
 assert.equal(w.petStatus().id,'G02')
 assert.equal(w.frame.weight,0)
 w.advance(1)
 assert(w.frame.weight>0&&w.frame.weight<.02)
})
test('early seat release completes landing and recovery before the next action',async()=>{
 const w=await simulate()
 w.petAction('S04')
 w.advance(12)
 w.petAction('D01b')
 w.advance(152)
 assert.equal(w.petStatus().id,'S04')
 assert(w.frame.time>=clips.seat.hold[1])
 assert.equal(w.frame.weight,1)
 w.advance(155)
 assert.equal(w.petStatus().id,'D01b')
 assert(w.frame.weight<.05)
})
test('only approved actions, manual completion and hold release',async()=>{
 const w=await simulate()
 assert.deepEqual(w.petControls.items.map(x=>x.id),['W01','G02','G01','D01b','blink'])
 assert.equal(w.petAction('W02'),false)
 for(const id of ['W01','G02','G01','D01b']){
   assert(w.petAction(id))
   w.advance(60)
   assert.equal(w.petStatus().id,id)
   w.advance(260)
   assert.equal(w.petStatus().id,'T02')
 }
 w.petAction('S04')
 w.advance(720)
 assert(w.petHolding())
 w.petAction('W01')
 w.advance(440)
 assert.equal(w.petStatus().id,'W01')
 w.advance(300)
 assert.equal(w.petStatus().id,'T02')
})
test('pause/resume never catches up hidden seconds',async()=>{
 const w=await simulate()
 w.petAction('W01')
 w.advance(105)
 const at=w.petStatus()
 w.petPause(true)
 w.advance(36000)
 assert.equal(w.petStatus().frames,at.frames)
 w.petPause(false)
 w.advance(1)
 assert(Math.abs(w.petStatus().elapsed-at.elapsed-1/60)<1e-6)
})
test('cold-start fallback and invalid live configuration preserve a working menu',async()=>{
 const w=await simulate({}, {...defaults,manual:['W01']})
 assert(w.result.fallback)
 assert(!w.petAction('G01'))
 const menu=w.petControls
 assert.throws(()=>w.petConfigure({}))
 assert.equal(w.petControls,menu)
 const b=await simulate({}, {})
 assert(b.petAction('G01'))
})
test('standalone renderer builds with no model directory',()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wanzhou-build-'))
 try{
  execFileSync(process.execPath,['scripts/bundle.mjs',tmp])
  const s=fs.readFileSync(path.join(tmp,'stage.html'),'utf8')
  assert(!/W02|shieldData|\.mp4|\/Users\/|preview\//.test(s))
  assert.match(s,/connect-src 'none'/)
  assert.match(s,/startPet/)
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
})
