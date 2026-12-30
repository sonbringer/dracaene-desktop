const motions={
  W01:{key:'walk',name:clips.walk.name},
  G02:{key:'show',name:clips.show.name},
  G01:{key:'guard',name:clips.guard.name},
  D01b:{key:'flower',name:clips.flower.name},
  S04:{key:'seat',name:'坐盾',persistent:true,toggle:'起身收盾'},
  blink:{name:'眨眼'}
}
const faceChannels=[...new Set([...motionMorphs,...PetFaces.names])]
const faces=PetFaces.create(faceChannels)
window.petExpression=faces.select
window.petExpressions=faces.items
let routes,yaw=0,pitch=20,manual=false
let viewportHeight=0,verticalPad=0
window.petViewport=(height,pad)=>{
  if(height>0&&Number.isFinite(height+pad)){viewportHeight=height;verticalPad=pad}
}
window.petYaw=n=>{if(Number.isFinite(n))yaw=n}
window.petPitch=n=>{if(Number.isFinite(n)){pitch=n;manual=true}}
window.petResetPitch=()=>{pitch=20;manual=false}
window.petConfigure=config=>{
  const next=createTriggers(config,motions)
  routes=next
  return window.petControls=next.menu
}
async function startPet(read,settings,backup,notify){
 let fallback=''
 try{petConfigure(settings)}catch(e){
   fallback=String(e)
   try{petConfigure(backup)}catch{petConfigure(defaultSettings)}
 }
 const ctx=await initialize(faceChannels,read)
 ctx.canvas.addEventListener('webglcontextlost',e=>{
   e.preventDefault()
   notify({error:'图形上下文已丢失'})
 })
 const demo=makeActions(ctx),{camera,rig,T}=ctx
 const paint=desktopView(demo)
 window.petHitTest=makePetHitTest(ctx.renderer)
 let id='T02',player,clip,key,transition,queued=null
 let time=0,idleSince=0,shut=-5,frames=0,prev=performance.now(),lastPat=-5
 let stopping=null
 const start=which=>{
   routes.reset()
   queued=null
   // A manual blink is one expression over idle, even when queued from a seat.
   if(which==='blink'&&time-shut>=.19)shut=time
   if(which==='blink'&&id==='T02')return
   stopping=null
   id=which==='blink'?'T02':which
   if(id==='T02'){idleSince=time;return}
   key=motions[id].key
   clip=clips[key]
   player=createPlayer(clip.duration,clip.hold)
   transition=Motion.transition(clip.duration,clip.hold)
   if(clip.hold)player.hold()
 }
 function request(which){
   if(which!=='T02'&&!routes.canSelect(which))return false
   if(motions[which]?.persistent&&queued===which){queued=null;return true}
   if(motions[id]?.persistent){
     if(which===id&&player.holding)which='T02'
     queued=which
     // Keep the existing rise and shield retrieval even for early clicks.
     if(player.holding)player.release()
   }else if(id==='T02'){
     if(which!=='T02')start(which)
   }else if(clip.cycle&&which==='T02'){
     // Fade a repeating motion from its current phase.
     stopping??=time
     queued=null
   }else queued=which===id?null:which
   return true
 }
 window.petHolding=()=>!!((id!=='T02'&&player.holding)||motions[queued]?.persistent)
 window.petAction=request
 window.petBlink=()=>request('blink')
 // AppKit sends normalized coordinates, origin at the top left of the view.
 // Project the live skull rather than using a fixed rectangle on screen.
 function head(){
   const center=rig.pos(16).add(new T.Vector3(0,.98,0))
   const ndc=center.clone().project(camera)
   const d=-center.applyMatrix4(camera.matrixWorldInverse).z
   const k=camera.projectionMatrix.elements[5]/(2*d)
   return {x:(ndc.x+1)/2,y:(1-ndc.y)/2,rx:k*1.62/camera.aspect,ry:k*1.67}
 }
 window.petHead=head
 window.petPat=(x,y)=>{
   if(id!=='T02'||time-lastPat<1.2)return false
   const h=head()
   if(!Number.isFinite(x+y)||((x-h.x)/h.rx)**2+((y-h.y)/h.ry)**2>1)return false
   const which=routes.headPat()
   if(!which)return false
   lastPat=time
   return request(which)
 }
 // A short return stroke inside the projected head. A single mouse pass,
 // a stationary cursor or a window drag should not count as a stroke.
 let stroke=null
 window.petStroke=(x,y)=>{
   const h=head()
   const dx=(x-h.x)/h.rx,dy=(y-h.y)/h.ry
   if(id!=='T02'||dx*dx+dy*dy>1){stroke=null;return false}
   if(!stroke||time-stroke.at>.85)stroke={origin:dx,peak:dx,at:time}
   if(Math.abs(dx-stroke.origin)>Math.abs(stroke.peak-stroke.origin))stroke.peak=dx
   if(Math.abs(stroke.peak-stroke.origin)<.42||Math.abs(dx-stroke.peak)<.34)return false
   stroke=null
   return petPat(x,y)
 }
 let scheduled=0,paused=false
 function tick(now){
   scheduled=0
   if(paused)return
   const dt=Motion.clamp((now-prev)/1000,0,.1);prev=now;time+=dt
   if(id==='T02'){
     const auto=routes.advance(dt,time-shut>.7)
     if(auto){
       // Avoid stacking a random wink onto the recorded idle blink.
       if(auto!=='blink'||time%4<.45||time%4>1.9)request(auto)
     }
   }
   if(id!=='T02'&&!player.holding&&(player.time+dt>=clip.duration||
      (stopping!==null&&time-stopping>=transition.exit))){
     // Finish a single cycle before the player's review loop wraps around.
     start(queued&&routes.canSelect(queued)?queued:'T02')
   }
   else if(id!=='T02'&&clip.hold&&!player.holding&&player.time<clip.hold[0]&&player.time+dt>=clip.hold[0]){
     // An early release finishes landing, then joins the matching exit pose.
     player.seek(clip.hold[1]+player.time+dt-clip.hold[0])
   }else if(id!=='T02')player.advance(dt)
   const scale=Math.min(2,devicePixelRatio||1)
   const resting=id==='T02'
   const weight=resting?0:transition.weightAt(player.time,stopping===null?0:time-stopping)
   paint(resting?'idle':key,resting?0:player.time,pitch,Math.round(innerWidth*scale),Math.round(innerHeight*scale),
     {blink:Motion.blink(time,shut),yaw,faces,follow:!manual,weight,breathTime:time,
      extent:viewportHeight?innerHeight/viewportHeight:1,pan:verticalPad/innerHeight})
   frames++
   scheduled=requestAnimationFrame(tick)
 }
 // Stop both the animation clock and random action timer when hidden.
 window.petPause=value=>{
   paused=!!value
   cancelAnimationFrame(scheduled)
   scheduled=0
   if(!paused){prev=performance.now();scheduled=requestAnimationFrame(tick)}
 }
 window.petStatus=()=>({frames,id,time,elapsed:id==='T02'?time-idleSince:player.time,
    paused,holding:petHolding(),pitch,yaw,expression:faces.selected,
    width:ctx.canvas.width,height:ctx.canvas.height})
 tick(performance.now())
 notify({ready:true,controls:petControls,faces:faces.items,fallback})
}

const host=window.webkit?.messageHandlers
if(host?.pet){
 const report=msg=>host.pet.postMessage(msg)
 window.addEventListener('error',e=>report({error:e.message||'绘制失败'}))
 host.files.postMessage('settings').then(({current,backup})=>
   startPet(name=>host.files.postMessage(name),current,backup,report)
 ).catch(e=>report({error:String(e)}))
}
