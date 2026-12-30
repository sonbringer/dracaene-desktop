import {chromium} from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
export const dir=path.resolve('.build/review')
const model=fs.realpathSync(process.env.PET_MODEL_DIR || 'assets/德蕾琪娜')
const hashes={
 '德蕾琪娜.pmx':'60055f983668d6b471c88c3ea88a0bb7046b47657c942482b5b5c08b926fc738',
 '武器.pmx':'2ee69ff127bfb3a3dd0f148a8f8d2dca82e50b0dfb8cb5f2321b061a75c73462'
}
export const files=new Set(['德蕾琪娜.pmx','武器.pmx',...['颜','体','体2','武器','肌+','发+'].map(n=>'tex/'+n+'.png')])
export function readLocal(name){
   if(!files.has(name))throw Error(name)
   const file=path.join(model,name)
   const stat=fs.lstatSync(file)
   if(fs.realpathSync(file)!==file || !stat.isFile() || !stat.size || stat.size>32*1024*1024)throw Error(name)
   const data=fs.readFileSync(file)
   if(hashes[name]&&createHash('sha256').update(data).digest('hex')!==hashes[name])throw Error('请使用原版 '+name)
   return data.toString('base64')
}
export function launch(){
 const args=['--mute-audio']
 if(process.platform==='darwin')args.push('--use-gl=angle','--use-angle=metal')
 return chromium.launch({channel:'chrome',args})
}
export async function lab(version,fn){
 if(version!=='after')throw Error('只允许本次构建')
 const browser=await launch()
 try{
 const p=await browser.newPage({viewport:{width:430,height:410},deviceScaleFactor:1.75,offline:true})
 const failed=[]
 p.on('pageerror',e=>{console.error(e);failed.push(e.message)})
 await p.exposeFunction('readLocal',readLocal)

 await p.addInitScript(()=>{
   window.now=1000
   Object.defineProperty(window,'requestAnimationFrame',{value:f=>{window.step=f;return 1}})
   Object.defineProperty(window,'cancelAnimationFrame',{value:()=>{window.step=null}})
   Object.defineProperty(performance,'now',{value:()=>now})
 })
 await p.goto(pathToFileURL(path.join(dir,version,'stage.html')).href)
 await p.evaluate(async()=>{
   const make=makeActions
   makeActions=ctx=>{
     window.ctx=ctx;window.demo=make(ctx)
     const old=ctx.renderer.render.bind(ctx.renderer)
     ctx.renderer.render=(...args)=>{
       window.drawnFace=ctx.model.morphTargetInfluences.slice()
       if(!window.dry)old(...args)
       else{ctx.scene.updateMatrixWorld();ctx.camera.updateMatrixWorld()}
     }
     return demo
   }
   window.ready=undefined
   await startPet(readLocal,defaultSettings,{},m=>window.ready=m)
   if(!ready.ready)throw Error(ready.error)
   window.tick=(n=1)=>{for(let i=0;i<n;i++)step(now+=1000/60)}
   window.pt=(i)=>ctx.rig.pos(i).project(ctx.camera).toArray().slice(0,2).map((v,j)=>(1+(j?-v:v))*[215,205][j])
   window.joints=[10,11,12,14,15,16,18,23,26,31,37,52,70,85,331,335]
   window.sample=()=>({state:petStatus(),pts:joints.map(pt),face:drawnFace,prop:ctx.flower.visible})
 })
 const out=await fn(p)
 if(failed.length)throw Error(failed[0])
 return out
 }finally{await browser.close()}
}
