import {dir,files,launch,readLocal} from './lab.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const root=process.cwd()
const code=fs.readFileSync(path.join(root,'desktop/windows/PetWindow.cs'),'utf8')
const body=code.match(/BuildStartScript\(int generation, string current, string backup\) => \$\$"""\s*([\s\S]+?)\s*""";/)[1]
const settings=fs.readFileSync(path.join(dir,'after/settings.json'),'utf8')
const run=body.replace('{{generation}}','17')
  .replace('{{JsonSerializer.Serialize(current)}}',()=>JSON.stringify(settings))
  .replace('{{JsonSerializer.Serialize(backup)}}',JSON.stringify('{}'))
assert(!run.includes('{{'))
const seen=[],errors=[]
const browser=await launch()
try{
 const p=await browser.newPage({viewport:{width:430,height:410},deviceScaleFactor:1.75,offline:true})
 p.on('pageerror',e=>errors.push(e.message.slice(0,160)))
 await p.exposeFunction('readMock',name=>{
   assert(files.has(name));seen.push(name)
   return readLocal(name)
 })
 await p.addInitScript(()=>{
  let listener
  window.events=[]
  window.chrome ??= {}
  window.chrome.webview={
   addEventListener:(tag,callback)=>{if(tag==='message')listener=callback},
   postMessage:async m=>{
    if(m.bridge!=='wanzhou-request'){events.push(m);return}
    const response={bridge:'wanzhou-response',generation:m.generation,id:m.id,ok:true,value:await window.readMock(m.name)}
    listener({data:{...response,generation:16,value:'not-the-current-generation'}})
    listener({data:JSON.parse(JSON.stringify(response))})
   }
  }
  Object.defineProperty(window,'requestAnimationFrame',{value:f=>window.step=f})
  Object.defineProperty(performance,'now',{value:()=>1000})
 })
 await p.goto(pathToFileURL(path.join(dir,'after/stage.html')).href)
 await p.evaluate(run); await p.evaluate(run)
 await p.waitForFunction(()=>events.length>0,null,{polling:100,timeout:30000})
 const [first]=await p.evaluate(()=>events)
 assert(first.message.ready,first.message.error)
 assert.deepEqual(first.message.controls.shortcut,{id:'S04',title:'坐盾',release:'起身收盾'})
 assert.deepEqual(first.message.controls.items.map(x=>x.id),['W01','G02','G01','D01b','blink'])
 assert.deepEqual(new Set(seen),files);assert.equal(seen.length,8)
 console.log('PASS Windows startup JS, mocked native transport, offline',browser.version(),seen)
 const result=await p.evaluate(()=>{
  let t=1000
  const tick=n=>{for(let i=0;i<n;i++){step(t+=100)}}
  const sequence=[]
  const sample=()=>{const s=petStatus(); sequence.push([s.id,s.holding,s.frames])}
  sample()
  const h=petHead(),hit=petHitTest(h.x,h.y),bg=petHitTest(.015,.04)
  document.dispatchEvent(new PointerEvent('pointerdown',{button:2,clientX:12,clientY:30}))
  document.dispatchEvent(new PointerEvent('pointerdown',{button:0,clientX:215,clientY:164}))
  document.dispatchEvent(new MouseEvent('contextmenu',{button:2}))
  document.dispatchEvent(new WheelEvent('wheel',{deltaY:-100}))
  const pat=petPat(h.x,h.y)
  tick(3);sample();tick(62);sample()
  petAction('S04')
  tick(82);sample();petAction('T02');tick(1);sample();tick(78);sample()
  petAction('S04');tick(35);sample()
  petAction('W01');tick(65);sample();tick(48);sample()
  return {sequence,hit,bg,pat,down:events.find(v=>v.input==='down'),events:events.map(v=>v.input||v.message?.error||'ready'),dimensions:[petStatus().width,petStatus().height]}
 })
 console.log('simulation',JSON.stringify(result))
 assert(result.hit&&!result.bg&&result.pat)
 assert.deepEqual(result.sequence.map(a=>a[0]),['T02','D01b','T02','S04','S04','T02','S04','W01','T02'])
 assert.deepEqual(result.down,{bridge:'wanzhou-input',generation:17,input:'down',x:0.5,y:0.4})
 assert(result.sequence[3][1]&&!result.sequence[4][1])
 assert.deepEqual(result.events,['ready','down','menu','wheel'])
 assert.equal(errors.length,0)
 console.log('PASS JS-only bridge with real user files, normalized coordinates, default controls, S04 -> W01, D01b. Not Windows hardware.')
}finally{await browser.close()}
