import {lab,dir} from './lab.mjs'
import fs from 'node:fs'
const summary=await lab('after',async p=>p.evaluate(()=>{
 dry=true
 const {bones,flower,shield,scene,rig}=ctx
 const view=desktopView(demo)
 petConfigure({...defaultSettings,auto:{intervalSeconds:[9,18],pool:[]}})
 const report={}
 const row=()=>{
  const a=Math.max(...shield.material.map(m=>m.opacity))
  return bones.flatMap(b=>b.matrixWorld.elements).concat(drawnFace,a,flower.matrixWorld.elements.map(v=>a*v))
 }
 const delta=(a,b)=>a.reduce((m,x,i)=>Math.max(m,Math.abs(x-b[i])),0)
 const sampleAt=(id,t,phase,idle=false)=>{
   view(id,t,20,753,718,{yaw:0,faces,follow:true,blink:0,weight:idle?0:Motion.transition(clips[id].duration,clips[id].hold).weightAt(t),breathTime:t+phase})
   return row()
 }
 const phase=68/60
 for(const id of ['flower','walk','show','guard','seat']){
   const clip=clips[id],d=clip.duration
   const audit=Motion.audit(d,t=>sampleAt(id,t,phase),{hz:60})
   const check=(t)=>delta(sampleAt(id,t,phase),sampleAt('flower',0,t+phase,true))
   const endErrors=[check(0),check(d)]
   if(Math.max(...endErrors)>1e-7)throw Error(id+' endpoint error')
   const seek=d*.63
   const first=sampleAt(id,seek,phase);sampleAt('seat',2.1,0);const second=sampleAt(id,seek,phase)
   const seekError=delta(first,second)
   if(seekError>1e-7)throw Error(id+' seek dependency '+seekError)
   report[id]={...audit,endErrors,seekError}
 }
 report.hold=Motion.audit(4,t=>sampleAt('seat',clips.seat.hold[0]+t,phase),{hz:60})
 report.idle=Motion.audit(4,t=>sampleAt('flower',0,t,true),{hz:60})
 if(report.hold.loopError>1e-6||report.idle.loopError>1e-6)throw Error('loop')
 let transitions=[]
 petYaw(90);petExpression('sad')
 tick(68)
 const h=petHead()
 if(!petStroke(h.x,h.y)&&!petStroke(h.x+h.rx*.64,h.y)&&!petStroke(h.x,h.y))throw Error('stroke')
 if(petPat(h.x,h.y))throw Error('duplicate')
 for(const next of ['W01','S04','G02','G01','blink']){
   const current=petStatus().id
   tick(15)
   petAction(next)
   for(let i=0;i<650;i++){
     const pts=joints.map(pt),morph=drawnFace.slice()
     tick()
     const name=petStatus().id
     if(name===current)continue
     const distance=Math.max(...joints.map((k,j)=>Math.hypot(...pt(k).map((v,m)=>v-pts[j][m]))))
     const fd=delta(morph,drawnFace)
     transitions.push({current,name,distance,fd})
     if(name!==(next==='blink'?'T02':next)||distance>1||fd>.2)throw Error(JSON.stringify(transitions))
     break
   }
 }
 if(transitions.length!==5)throw Error('queue')
 return {...report,transitions}
}))
console.log(JSON.stringify(summary,null,2))
fs.writeFileSync(dir+'/checks/audit.json',JSON.stringify(summary,null,2))
