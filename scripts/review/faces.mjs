import {lab} from './lab.mjs'
import assert from 'node:assert/strict'
const data=await lab('after',p=>p.evaluate(()=>{
 dry=true
 petConfigure({...defaultSettings,auto:{intervalSeconds:[9,18],pool:[]}})
 const changes=(a,b)=>Math.max(...a.pts.map(([x,y],i)=>Math.hypot(x-b.pts[i][0],y-b.pts[i][1])))
 let count=0,maxIn=0,maxOut=0,foot=0,peakFace=0
 for(const item of petExpressions){
  petExpression(item.id)
  for(const phase of [0,.6,1.06,1.13,1.23,1.6,2.1,2.5,3.95]){
   tick(Math.round(Motion.mod(phase-petStatus().time,4)*60)+240)
   const start=sample(),foot0=[52,85].map(k=>ctx.rig.pos(k))
   const h=petHead();if(!petPat(h.x,h.y))throw Error('pat')
   tick();let s=sample()
   maxIn=Math.max(maxIn,changes(start,s))
   peakFace=Math.max(peakFace,...s.face.map((x,i)=>Math.abs(x-start.face[i])))
   tick(175)
   foot=Math.max(foot,foot0[0].distanceTo(ctx.rig.pos(52)),foot0[1].distanceTo(ctx.rig.pos(85)))
   for(let i=0;i<300&&petStatus().id==='D01b';i++){s=sample();tick()}
   if(petStatus().id!=='T02')throw Error('未能回到自然待机')
   maxOut=Math.max(maxOut,changes(sample(),s))
   count++
  }
 }
 return {count,maxIn,maxOut,foot,peakFace}
}))
console.log(data)
assert(data.count===90&&data.foot<1e-7&&data.maxIn<.5&&data.maxOut<.5)
