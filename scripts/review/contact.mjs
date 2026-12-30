// Measure the presented model. Keep the diagnostic code out of the desktop app.
import {lab,dir} from './lab.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const result=await lab('after',async p=>{
  await p.evaluate(fs.readFileSync('desktop/motion/contact.js','utf8')+'\nwindow.surfaceFor=supportSurface')
  return p.evaluate(()=>{
    dry=true
    const {T,model,shield,rig,renderer,camera,canvas,scene}=ctx
    const view=desktopView(demo)
    const draw=(id,t,w=430,h=410)=>view(id,t,20,w,h,{yaw:0,faces,follow:true,blink:0,
      weight:Motion.transition(clips[id].duration,clips[id].hold).weightAt(t),breathTime:t+1.135})
    const sets={hips:[],legs:[],boots:[],skirt:[]}
    const {position,skinIndex}=model.geometry.attributes
    for(let j=0;j<position.count;j++){
      const i=skinIndex.getX(j)
      if([11,123,124,128,129].includes(i))sets.hips.push(j)
      if((i>=47&&i<=51)||(i>=80&&i<=84))sets.legs.push(j)
      if([52,53,54,85,86,87].includes(i))sets.boots.push(j)
      if((i>=131&&i<227)||i>=349)sets.skirt.push(j)
    }
    // Report coverage and signed clearance independently for each group.
    const seat=[2.71,3.71,4.71,5.71,6.71].map(t=>{
      draw('seat',t)
      const surface=surfaceFor(T,shield)
      const gaps=Object.entries(sets).map(([key,ids])=>{
        const {tested,min,near,below}=surface.measure(model,ids)
        return [key,{tested,min,near,below}]
      })
      return {t,ground:surface.ground,...Object.fromEntries(gaps)}
    })
    const pt=new T.Vector3(),roots=[]
    let soleError=0
    // One full stride, outside the entry/exit blending intervals.
    for(let j=0;j<=64;j++){
      draw('walk',(64+j)/60)
      const low=Math.min(...sets.boots.map(i=>model.applyBoneTransform(i,pt.fromBufferAttribute(position,i)).applyMatrix4(model.matrixWorld).y))
      soleError=Math.max(soleError,Math.abs(low))
      roots.push(rig.pos(10))
    }
    dry=false
    const cover=[]
    for(const [w,h] of [[512,512],[420,520],[820,565]]){
      const out=document.createElement('canvas')
      out.width=w;out.height=h
      const g=out.getContext('2d',{willReadFrequently:true})
      const read=()=>{g.clearRect(0,0,w,h);g.drawImage(canvas,0,0);return g.getImageData(0,0,w,h).data}
      let maxPixels=0,at=0
      for(let n=0;n<=12;n++){
        const t=1.18+n*(2.12-1.18)/12
        draw('guard',t,w,h)
        const a=read()
        model.visible=false
        renderer.render(scene,camera)
        model.visible=true
        const b=read()
        let pixels=0
        for(let k=0;k<a.length;k+=4){
          if(Math.abs(a[k]-b[k])>4 || Math.abs(a[k+1]-b[k+1])>4 ||
             Math.abs(a[k+2]-b[k+2])>4 || Math.abs(a[k+3]-b[k+3])>4)pixels++
        }
        if(pixels>maxPixels){maxPixels=pixels;at=t}
      }
      cover.push({w,h,maxPixels,at:maxPixels?at:null})
    }
    return {seat,walk:{soleError,rootDelta:roots[0].distanceTo(roots.at(-1))},cover}
  })
})
fs.writeFileSync(dir+'/checks/contact.json',JSON.stringify(result,null,2))
console.table(result.seat.map(s=>({t:s.t,ground:s.ground,hips:s.hips.min,legs:s.legs.min,boots:s.boots.min})))
console.log(result.walk,result.cover)
// Regression limits for the supported rig, in model units except for pixels.
for(const s of result.seat){
  assert(Math.abs(s.ground)<1e-6)
  for(const part of [s.hips,s.legs,s.boots])assert(part.tested>0 && part.near>0 && part.below===0)
  assert.equal(s.skirt.below,0)
}
assert(result.walk.rootDelta<1e-6 && result.walk.soleError<.01)
assert(result.cover.every(frame=>frame.maxPixels===0))
