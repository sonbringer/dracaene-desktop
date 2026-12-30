import {lab,dir} from './lab.mjs'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
const chapters=[
 ['D01b',68,60,288,'default'],
 ['smirk',117,60,288,'smirk'],
 ['W01',117,48,360,'default'],
 ['G01',68,48,312,'default'],
 ['G02',117,48,366,'default'],
 ['S04',117,48,666,'default'],
 ['stop',204,48,186,'smirk']
]
for(const id of process.argv.slice(2))if(!chapters.some(([key])=>key===id))throw Error('未知样片 '+id)
execFileSync('ffmpeg',['-version'],{stdio:'ignore'})
const codec=['-pix_fmt','yuv420p','-c:v','libx264','-preset','veryfast','-crf','15','-movflags','+faststart','-an']
const run=args=>spawn('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],{stdio:['pipe','ignore','inherit']})
const ok=async p=>{const [n]=await once(p,'exit');if(n)throw Error('ffmpeg '+n)}
for(const [id,phase,trigger,n,expression] of chapters){
 if(process.argv.length>2&&!process.argv.includes(id))continue
 console.log('recording',id,new Date())
 const ver='after'
 await lab(ver,async p=>{
   const ff=run(['-f','image2pipe','-framerate','60','-c:v','mjpeg','-i','pipe:0',...codec,dir+'/checks/'+id+'-'+ver+'.mp4'])
   const done=ok(ff).then(()=>null,error=>error)
   let error
   ff.stdin.on('error',e=>{error=e})
   try{
   await p.evaluate(({id,phase,trigger,expression})=>{
     window.dry=true
     petConfigure({...defaultSettings,auto:{intervalSeconds:[9,18],pool:[]}})
     petExpression(expression)
     tick(phase-trigger)
     window.dry=false
     const c=document.createElement('canvas'); c.width=752;c.height=718
     const g=c.getContext('2d',{alpha:false})
     window.capture=i=>{
       if(i===trigger+1){
         const h=petHead()
         if(!(['D01b','smirk'].includes(id)?petPat(h.x,h.y):petAction(id==='stop'?'W01':id)))throw Error(id)
       }
       if((id==='stop'&&i===trigger+61)||(id==='S04'&&i===trigger+240))petAction('T02')
       if(i===0)step(now);else tick()
       g.fillStyle='#f5f3ee';g.fillRect(0,0,c.width,c.height);g.drawImage(ctx.canvas,0,0)
       return c.toDataURL('image/jpeg',.97).split(',')[1]
     }
   },{id,phase,trigger,expression})
   for(let i=0;i<n;i+=4){
     const frames=await p.evaluate(i=>[0,1,2,3].map(j=>capture(i+j)),i)
     for(let j=0;j<4&&j+i<n;j++){
       if(error)throw error
       if(!ff.stdin.write(Buffer.from(frames[j],'base64')))await once(ff.stdin,'drain')
     }
   }
   }finally{ff.stdin.end();const err=await done;if(err)throw err}
 })
 console.log('ready',id,new Date())
}
