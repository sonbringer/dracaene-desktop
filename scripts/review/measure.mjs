import {lab,dir} from './lab.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const version='after'
{
 const results=await lab(version,p=>p.evaluate(()=>{
   dry=true
   const {bones,rig,T,model,flower}=ctx
   const changes=(a,b)=>{
     const d=a.pts.map(([x,y],i)=>Math.hypot(x-b.pts[i][0],y-b.pts[i][1]))
     return {max:Math.max(...d),head:d[5],feet:Math.max(d[11],d[13]),face:Math.max(...a.face.map((x,i)=>Math.abs(x-b.face[i])))}
   }
   const rows=[]
   petConfigure({...defaultSettings,auto:{intervalSeconds:[9,18],pool:[]}})
   for(const name of ['D01b','W01','G01','G02','S04','stop']){
    for(const phase of [0,1.14,1.95,3.4]){
     petExpression(phase===1.95?'happy':'default')
     tick(Math.floor(Motion.mod(phase-(petStatus().time),4)*60+.5)+240)
     const origin=sample()
     if(name==='D01b'){const h=petHead();if(!petPat(h.x,h.y))throw Error('pat')}
     else petAction(name==='stop'?'W01':name)
     let last=origin,first,out,record=[],stop=[],maxFoot=0
     const foot=[rig.pos(52),rig.pos(85)]
     for(let j=0;j<700;j++){
       if(name==='S04'&&j===234)petAction('T02')
       if(name==='stop'&&j===42)petAction('T02')
       tick()
       const row=sample(),d=changes(last,row)
       if(name==='D01b')maxFoot=Math.max(maxFoot,foot[0].distanceTo(rig.pos(52)),foot[1].distanceTo(rig.pos(85)))
       if(!first)first=d
       if(name==='stop'&&j>=42)stop.push(d.max)
       record.push(d)
       if(row.state.id==='T02'){out=d;break}
       last=row
     }
     if(!out)throw Error('timeout '+name)
     const peaks=record.map(d=>d.max)
     const peak=Math.max(...peaks)
     rows.push({name,phase,frames:record.length,in:first.max,out:out.max,eyeIn:first.face,eyeOut:out.face,maxFoot,peak,peakFrame:peaks.indexOf(peak),start:peaks.slice(0,3),end:peaks.slice(-3),stop})
    }
   }
   return rows
 }))
 assert.equal(results.length,24)
 assert(results.every(r=>Number.isFinite(r.peak) && r.maxFoot<1e-7 && r.in<.5 && r.out<.5))
 fs.writeFileSync(dir+'/checks/'+version+'.json',JSON.stringify(results,null,2))
 console.log(version)
 console.table(results.map(({start,end,stop,...row})=>Object.fromEntries(Object.entries(row).map(([n,k])=>[n,typeof k==='number'?+k.toFixed(3):k]))))
 console.log('stop',results.at(-1).stop.map(x=>x.toFixed(2)))
}
