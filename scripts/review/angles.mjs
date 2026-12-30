import {lab,dir} from './lab.mjs'
import fs from 'node:fs'
const sheet=await lab('after',p=>p.evaluate(()=>{
 const view=desktopView(demo)
 const c=document.createElement('canvas');c.width=1200;c.height=5*206
 const g=c.getContext('2d'); g.fillStyle='#eeeae4';g.fillRect(0,0,c.width,c.height)
 const shots=[['flower',.62],['walk',.175],['guard',1.3],['show',2.2],['seat',4]]
 let i=0
 for(const [id,t] of shots){
  let j=0
  for(const yaw of [0,90,180])for(const time of [.133,t]){
    view(id,time,20,753,718,{yaw,faces,follow:true,blink:0,weight:Motion.transition(clips[id].duration,clips[id].hold).weightAt(time),breathTime:time+1.135})
    g.drawImage(ctx.canvas,200*j++,206*i+8,200,191)
  }
  i++
 }
 return c.toDataURL().split(',')[1]
}))
fs.writeFileSync(dir+'/checks/angles.png',Buffer.from(sheet,'base64'))
