function makeActions(ctx){
 const {T,bones:B,rig,model,shield,flower}=ctx
 const {rise,gate,blink,mix,clamp}=Motion
 const {place,pos,helper,rest,arms,reach,vec:v}=rig
 const r=Math.PI/180, q=()=>new T.Quaternion(), euler=(x,y,z,order='YXZ')=>q().setFromEuler(new T.Euler(x*r,y*r,z*r,order))
 const rot=(i,...a)=>B[i].quaternion.copy(euler(...a))
 // The standing solution does not depend on the sample time.
 rig.reset()
 stand(T,B,base)
 const standing=B.map(b=>[b.position.clone(),b.quaternion.clone()])
 function basePose(){
   B.forEach((b,i)=>{b.position.copy(standing[i][0]);b.quaternion.copy(standing[i][1])})
   model.morphTargetInfluences.fill(0)
   rig.expressions(0,.13,.38,0,0,0)
 }
 const face=(shut,smile=.48,open=0,brow=.17)=>rig.expressions(.49*shut,brow,smile,open,.51*shut,0)
 const all=B.map((_,i)=>i)
 const snap=(ids=all)=>{
  const saved=ids.map(i=>[B[i],B[i].position.clone(),B[i].quaternion.clone()])
  return a=>{for(const [b,p,g] of saved){b.position.lerp(p,a);b.quaternion.slerp(g,a)}}
 }
 const armIds=s=>all.filter(i=>s===1?(i>=22&&i<=41||i>=90&&i<=104):(i>=55&&i<=74||i>=105&&i<=119))
 const arm=(s,target,pole,dir,thumbDir,curl=.3,settings={})=>{
  arms(s,{offset:[s*.16,0,.14],dir,thumbDir,pole,curl:typeof curl==='number'?[curl*.73,curl,curl+.07,curl+.14]:curl,thumb:[[s*5,s*12,s*4],[0,0,0],[0,0,-s*8]],roll:-s*16,twist:s*16,deltoid:.11,...settings},v(...target))
 }
 function leg(s,target,pole,angles){
   const o=s>0?0:33
   reach(47+o,49+o,52+o,v(...target),v(...pole))
   place(52+o,euler(...angles))
   helper(51+o,49+o,.5);helper(53+o,52+o,.5)
 }
 const roots=all.filter(i=>B[i].parent===B[13]&&B[i].name.includes('Skirt'))
 const aim=(x,y,z,ex=0,ey=0)=>{
  rot(15,.28*x,.32*y,.22*z);rot(16,.72*x,.68*y,.78*z)
  rot(18,1+ex,-1.7+ey,0);rot(20,2.9+ex,-1.6+ey,0)
 }
 const landing=-8.42,impact=1.41,flatAt=1.72
 const hold=cfg[4].shield,flat=euler(-90,180,0)
 const shieldStart=euler(...hold.angles,'ZYX')
 flower.position.set(0,0,0);flower.quaternion.copy(flat)
 const sets={boots:[],leftFoot:[],rightFoot:[]}
 const attrs=model.geometry.attributes
 for(let j=0;j<attrs.position.count;j++){
   const i=attrs.skinIndex.getX(j)
   if((i>=52&&i<=54)||(i>=85&&i<=87)){
     sets.boots.push(j)
     sets[i<80?'leftFoot':'rightFoot'].push(j)
   }
 }
 const walk=makeWalk(ctx,sets)
 rig.pose(2)
 const breathe=driver(T,rig,B,model,tracks)
 const idleBase=snap()
 let restingLastFrame=false
 function idleAt(t,continuous=false){
   // The idle solver restores all channels it touches. Reset the full rig
   // only when coming from another motion or entering a transition.
   if(!continuous||!restingLastFrame){rig.reset();idleBase(1)}
   breathe(Motion.mod(t,4)*30)
 }
 idleAt(0)
 const startFeet=[pos(52),pos(85)]
 const shoes=[idle.left.shoeYaw,idle.right.shoeYaw]
 rig.pose(4)
 const t04Feet=[pos(52),pos(85)]
 const original=snap(),origFace=model.morphTargetInfluences.slice()
 function drape(f,bow,swing=0){
  for(const i of roots){
   const x=rest[i].x,z=rest[i].z
   let front=rise(z,.03,.77),back=1-rise(z,-.4,.12),side=1-front-back
   const bend=(a,b,c)=>f*(a*front+b*side+c*back)
   const spread=Math.sign(x)*bend(.5,6,8)
   rot(i,bend(-18,-8,-5)-bow*.42,0,spread+swing)
   rot(i+4,bend(-34,-15,-3),0,spread*.6)
   rot(i+8,bend(-2,-10,6),0,-spread*.22)
   if(B[i+12]?.parent===B[i+11])rot(i+12,bend(8,0,0),0,0)
  }
 }
 const seat=clips.seatKeys
 // Fitted to the top of the inverted petal mesh, in PMX units and degrees.
 const fit={drop:5.7185,setback:.176,ankleX:2.647,ankleY:3.858,ankleZ:.408,
   poleX:-.351,poleY:-.419,footPitch:69.434,footYaw:-6.982,pelvis:-36.803}
 // Rigid prop. Evaluate support from actual vertices at the current orientation.
 const propPts=Array.from({length:shield.geometry.attributes.position.count},(_,i)=>v().fromBufferAttribute(shield.geometry.attributes.position,i).add(shield.position))
 const axes=new T.Matrix4()
 function groundAt(rot){
   const m=axes.makeRotationFromQuaternion(rot).elements
   let low=Infinity
   for(const {x,y,z} of propPts)low=Math.min(low,x*m[1]+y*m[5]+z*m[9])
   return -low
 }
 const floor=groundAt(flat)
 const curve=Motion.curve
 const rotateOut=curve([[.7,0],[.88,.035],[1.13,.395],[1.41,.91],[1.49,1]])
 const throwX=curve([[.7,2.62],[.88,2.95],[1.10,2.41],[1.41,.135],[1.53,0]])
 const throwZ=curve([[.7,-3.9],[.89,-4.42],[1.13,-6.56],[1.41,-8.30],[1.52,landing]])
 const rimPath=curve([[.7,-3.9],[.89,-4.42],[1.01,-5.38],[1.13,-7.05],[1.21,-7.99],[1.31,-8.23],[1.41,-8.39],[1.52,landing]])
 const angleAfter=curve([[1.41,-6.5],[1.48,0],[1.521,1.78],[1.557,0],[1.6,-.61],[1.64,0],[1.677,.12],[flatAt,0]])
 const startY=groundAt(shieldStart)
 const endTilt=shieldStart.clone().slerp(flat,rotateOut(impact))
 const impactY=groundAt(endTilt)
 // A gravity arc up to the first edge strike. Then rock around the lowest rim.
 const release=1.13,apex=6.89,vy=-3.4,dt=impact-release
 const gravity=2*(apex+vy*dt-impactY)/(dt*dt)
 const propOpacity=shield.material.map(m=>[m,m.transparent,m.opacity,m.depthWrite])
 const opac=a=>{
   flower.visible=a>0
   for(const [m,transparent,opacity,write] of propOpacity){
     m.opacity=opacity*a;m.transparent=transparent||a<1;m.depthWrite=write&&a===1
   }
 }
 function toss(t){
   const a=gate(t,.31,.63,9.28,9.64)
   opac(a)
   const f=flower.quaternion
   if(t<impact){
     f.copy(shieldStart).slerp(flat,rotateOut(t))
     const d=t-release
     const y=d>=0?apex+vy*d-.5*gravity*d*d:mix(startY,apex,rise(t,.72,1.06))+Math.max(0,1-Math.abs(d)/.14)*(-3.4*d)
     flower.position.set(throwX(t),Math.max(groundAt(f),y),rimPath(t))
   }else if(t<8.34){
     const rock=angleAfter(t)
     f.copy(flat).slerp(endTilt,-rock/6.5)
     flower.position.set(throwX(t),rock===0?floor:groundAt(f),rimPath(t))
   }else{
     const k=1-rise(t,8.34,9.265)
     f.copy(shieldStart).slerp(flat,k)
     flower.position.set(hold.center[0]*(1-k)+1.3*Math.sin(Math.PI*k),
       Math.max(groundAt(f),mix(startY,floor,k)+2.65*Math.sin(k*Math.PI)),
       mix(hold.center[2],landing,k)-1.8*Math.sin(k*Math.PI))
   }
 }
 const flight=curve([[1.79,0],[1.905,.087],[2.14,.57],[2.38,.978],[2.5,1],[7.46,1],[7.68,.86],[8.08,.12],[8.24,0]])
 // Keep T02 intact, including its current breathing phase, when the prop isn't needed.
 function sit(t){
  const {free,bend,fold,lift,bow,turn,spread,lap}=seat.at(t)
  const f=gate(t,.035,1.34,8.52,9.94),settled=gate(t,2.74,3.04,7.04,7.33)
  const wave=Math.sin((t-3.04)*Math.PI/2)*settled
  const lag=seat.at(t-.083),move=(lag.bow-bow)*f*(1-settled)
  const travel=flight(t)
  toss(t)
  const dodge=1-gate(t,.47,.767,9.245,9.524)
  const wristOffset=throwZ(t)-rimPath(t)
  const retrieve=gate(t,8.56,8.84,8.89,9.101)
  const separation=1.25*dodge+.88*retrieve+.4*gate(t,.945,1.11,1.22,1.42)+.46*gate(t,8.69,8.979,9.22,9.61)
  flower.position.z-=separation
  const draw=gate(t,.045,.959,8.61,9.97)
  let restIdle,idleFace
  if(draw<1){
    idleAt(t<5?t:t-10)
    if(!draw)return
    restIdle=snap()
    idleFace=model.morphTargetInfluences.slice()
  }
  const shoulderTurn=gate(t,.16,.98,1.06,1.62)+gate(t,8.29,8.94,9.05,9.74)
  const reaching=gate(t,.19,.71,1.04,1.395)+gate(t,8.56,9.1,9.24,9.75)
  basePose()
  B[10].position.add(v(.12*Math.sin(turn*.1),-fit.drop*bend+lift+.012*fold*rise(bow,3,16),-fit.setback*bend-.22*spread))
  rot(11,1+fit.pelvis*fold,0,0);rot(12,1+bow*.43,.24*turn+13*shoulderTurn,0);rot(13,-1,0,0)
  rot(14,2+4*lap+bow*.57-.87*wave,turn*.29+6*shoulderTurn,-1.8*lap+.75*wave-3*shoulderTurn)
  B[14].position.y+=.06*wave
  aim(-3+6*bend+bow*.43+move*.38-.91*wave,turn*.72+3*lap+8*shoulderTurn,-2.5*lap+1.7*wave,-2-2*lap+bow*.45,turn*.56)
  for(const s of [1,-1]){
   const o=s>0?0:33,p=startFeet[s>0?0:1]
   B[42+o].position.x=s*.93;B[42+o].position.add(v(0,.102*fold,0).applyQuaternion(B[42+o].parent.getWorldQuaternion(q()).invert()))
   leg(s,[mix(p.x,s*fit.ankleX,fold),mix(p.y,fit.ankleY,fold)+lift*(1-.39*fold),mix(p.z,fit.ankleZ,fold)-.66*Math.sin(fold*Math.PI)],
      [s*mix(-.196,fit.poleX,fold),fit.poleY*fold,1],[mix(0,fit.footPitch,fold)+16*Math.sin(Math.PI*fold),mix(shoes[s>0?0:1],s*fit.footYaw,fold),0])
   const onLap=seat.at(t-(s>0?.062*(1-settled):0)).lap
   // While both hands are on the lap, the loose-arm branch has zero
   // influence. Avoid two IK passes and two snapshots per arm.
   const lapTarget=[s*.56,5.70,3.08+(s>0?.12:0)]
   const setLap=()=>arm(s,lapTarget,[s*.55,-1,-.75],[-s*.39,-.36,.92],[-s*.78,.28,-.56],.24,{offset:[s*.18,-.08,.11]})
   if(onLap===1){setLap();continue}
   const root=pos(26+o)
   const off=armIds(s), saved=snap(off)
   arm(s,[root.x+s*(.93+2.45*spread),root.y-4.15+2.26*spread,root.z+.57+.85*spread],[s*.45,-1,-.7],[s*(.44+spread*.4),-1+.47*spread,.32],[s*.1,0,1],.26)
   saved(1-rise(free,0,.84))
   const loose=snap(off)
   setLap()
   loose(1-onLap)
  }
  drape(fold,bow,move*.21)
  // Fan the side panels around each boot. Include the PMX's secondary chains.
  for(const i of roots){
    const side=Math.sign(rest[i].x)
    const x=Math.abs(rest[i].x)
    const k=rest[i].z>.48?0:x>.93&&x<.99?.53:x>.7?1:x>.48?.36:0
    if(k){
      const around=side*k*rise(fold,.32,.95)*r
      B[i].rotateZ(26*around);B[i+5].rotateZ(-10*around)
    }
  }
  // The arm may reach the rim before the body has finished turning.
  // Blend the torso against T02, never against the presentation pose.
  if(draw<1)restIdle(1-draw)
  // Keep the hand attached to the same rim point until the weight is released.
  const away=gate(t,1.046,1.386,8.623,9.105)
  if(away<1&&draw>0){
    const relaxed=snap(armIds(1))
    const edge=t<2?Math.min(1.103,t):Math.max(8.975,t)
    const delta=(t<2?shieldStart.clone().slerp(flat,rotateOut(edge)):shieldStart.clone().slerp(flat,1-rise(edge,8.34,9.265))).multiply(shieldStart.clone().invert())
    const spec=cfg[4].armL
    const follow=a=>v(...a).applyQuaternion(delta).toArray()
    const wrist=v(...spec.wrist).sub(v(...hold.center)).applyQuaternion(delta).add(flower.position)
    wrist.z+=separation+wristOffset
    if(t!==edge){
      const k=t<2?rotateOut(edge):1-rise(edge,8.34,9.265)
      const d=edge-release
      wrist.copy(v(...spec.wrist)).sub(v(...hold.center)).applyQuaternion(delta)
      wrist.add(t<2?v(throwX(edge),apex+(1-Math.abs(d)/.14)*(-3.4*d),throwZ(edge)):
       v(hold.center[0]*(1-k)+1.3*Math.sin(Math.PI*k),mix(startY,floor,k)+2.65*Math.sin(k*Math.PI),mix(hold.center[2],landing,k)-1.8*Math.sin(k*Math.PI)))
    }
    arms(1,{...spec,dir:follow(spec.dir),thumbDir:follow(spec.thumbDir)},wrist)
    relaxed(1-(1-away)*reaching)
  }
  B[10].position.z+=landing*travel
  for(const j of [331,335])B[j].rotateX((move*1.08+wave*1.7)*r)
  face(blink(t,.99)+blink(t,2.39,.22)+blink(t,4.36,.18)+blink(t,7.26)+blink(t,8.26),.64+.15*wave,.048+.018*wave)
  if(draw<1)model.morphTargetInfluences.forEach((x,j,a)=>a[j]=mix(idleFace[j],x,draw))
 }
 function show(t){
   const {body,hand,wave,toe}=clips.show.at(t)
   const d=t<2?t:t-clips.show.duration
   idleAt(d)
   const restFace=model.morphTargetInfluences.slice()
   const pose=snap(all.filter(i=>i<22||i>119))
   const hands=snap(armIds(1)),other=snap(armIds(-1))
   const legs=snap(all.filter(i=>i>=42&&i<=54||i>=75&&i<=87))
   original(1)
   pose(1-body);hands(1-hand);other(1-wave);legs(1-toe)
   if(t>0&&t<1.08||t>3.13&&t<4.42){
     const l=gate(t,.065,.498,3.764,4.343),rr=gate(t,.473,1.036,3.176,3.791)
     B[10].position.x+=-.17*Math.sin(Math.PI*l)+.13*Math.sin(Math.PI*rr)
     for(const side of [0,1]){
       const f=side?rr:l,j=side?33:0,sign=side?-1:1
       const dest=startFeet[side].clone().lerp(t04Feet[side],f)
       dest.y+=(side?.39:.29)*Math.sin(Math.PI*f)**2
       const preserve=snap([47+j,49+j,51+j,52+j,53+j])
       leg(sign,dest.toArray(),[sign*mix(-.19,.12,f),0,1],[side?-13*f:0,mix(shoes[side],side?58:8,f),0])
       preserve(1-gate(t,.002,.135,.915,1.078)-gate(t,3.132,3.265,4.229,4.418))
     }
   }
   model.morphTargetInfluences.forEach((x,j,a)=>a[j]=mix(restFace[j],origFace[j],body))
   opac(gate(t,.25,.705,3.57,4.06))
   flower.quaternion.copy(shieldStart)
   flower.position.set(hold.center[0],startY,hold.center[2]-1.95*(1-hand))
   grounded(0)
 }
 // The guard hand sweeps around the outside of the rim. Both feet hold
 // their idle footprints. No T04 shoulder, foot or expression channels.
 function guard(t){
   const {step,turn,lift,squat:a,brace,bow}=clips.guard.at(t)
   idleAt(t<1.9?t:t-clips.guard.duration)
   const recover=snap(),restFace=model.morphTargetInfluences.slice()
   const weight=gate(t,.005,.535,2.74,3.585)
   const delayed=clips.guard.at(t-.084).bow-bow
   const breathe=gate(t,1,1.26,2.085,2.37)*Math.sin(4.8*(t-1.08))
   opac(gate(t,.11,.392,2.965,3.357))
   const sweep=turn*Math.PI/2
   flower.quaternion.copy(euler(-8+5*(1-turn),69*(1-turn),-6*lift,'ZYX'))
   flower.position.set(5.38*Math.cos(sweep),groundAt(flower.quaternion)+2.06*lift,1.33+2.51*Math.sin(sweep))
   if(!weight){grounded(0);return}
   B[10].position.add(v(.135*Math.sin(Math.PI*turn),-5.25*a,-2.15*a))
   rot(11,1,4*(1-a),0);rot(12,2+9*a,12*(1-turn)*step,0);rot(13,8*a,0,0)
   rot(14,3+32*bow-.62*breathe,6*(1-turn),-2.6*(1-turn))
   aim(3+13*bow+5*delayed-.83*breathe,6+2*a,-3*a,0,4*turn)
   for(const s of [1,-1]){
     const o=s>0?0:33
     leg(s,startFeet[s>0?0:1].toArray(),[s*mix(-.159,.118,a),0,1],[0,shoes[s>0?0:1],0])
     const loose=snap(armIds(s))
     if(s===1){
       const reach=gate(t,.035,.479,2.803,3.35)
       const hand=flower.localToWorld(v(.78-.83*(1-turn),.55+2.65*(1-turn),-.535-.21*Math.sin(Math.PI*turn)))
       const dir=v(.03,.57,.85).applyQuaternion(flower.quaternion)
       const thumb=v(-1,-.25,0).applyQuaternion(flower.quaternion)
       arm(s,hand.toArray(),[1-.78*a,-.89,-.6],dir.toArray(),thumb.toArray(),.29,{offset:[.32,.12,.11]})
       loose(1-reach)
     }else{
       arm(s,[-.78,6.86+lift*2.2+.036*breathe,3.25],[-.22,-.89,-.5],[-.09,1,.33],[1,0,.03],.23)
       loose(1-brace)
     }
     B[331+(s>0?0:4)].rotateX(.38*delayed+.036*breathe)
   }
   for(const i of roots){
     const z=rest[i].z,x=rest[i].x,f=rise(z,.05,.8),b=1-rise(z,-.4,.2),side=1-f-b
     const tilt=(front,mid,back)=>a*(f*front+side*mid+b*back)
     const spread=Math.sign(x)*tilt(0,4,7),front=rise(z,-.18,.71)
     rot(i,tilt(-15,-9,4)+((-32+4*x)*front+2*(1-front))*a,0,spread)
     rot(i+4,tilt(-35,-14,8),0,spread*.7)
     rot(i+8,tilt(-19,-9,19),0,-spread*.2)
     if(f>.01&&B[i+12].parent===B[i+11])rot(i+12,tilt(9,0,0),0,0)
   }
   recover(1-weight)
   face(blink(t,.24)+blink(t,.89)+blink(t,2.38),.23,0,.2)
   model.morphTargetInfluences.forEach((x,j,b)=>b[j]=mix(restFace[j],x,weight))
   grounded(0)
 }
 function cup(t){
   basePose()
   const {upR,upL,cupR,cupL,incline,tilt,smile}=clips.cupKeys.at(t)
   const settle=gate(t,.45,.762,1.814,2.05)
   const eye=gate(t,.203,.46,1.82,2.17)
   const breath=Math.sin((t-.58)*4.07)*smile
   const lag=(clips.cupKeys.at(t-.092).tilt-tilt)*gate(t,0,.1,2.34,2.58)
   const back=snap([...all.slice(0,22),...all.slice(131,227)])
   const resetArms=[snap(armIds(1)),snap(armIds(-1))]
   rig.pose(3)
   rot(15,-3,2,-2.85);rot(16,-2,-1,-5.2)
   back(1-clamp(incline))
   B[14].position.y+=.074*breath-.17*(incline-tilt)
   B[14].rotateX((incline-tilt)*.113)
   B[16].rotateZ((incline-tilt)*.14+.029*breath+.09*lag)
   B[16].rotateX(.039*lag-.014*breath)
   B[16].rotateX(r*(3*settle-1.55*gate(t,.305,.496,.514,.77)))
   B[18].rotateX(-.052*eye);B[20].rotateX(-.052*eye)
   const chin=v(0,14.54,.60).sub(rest[16]).applyQuaternion(B[16].getWorldQuaternion(q())).add(pos(16))
   for(const s of [1,-1]){
     const delayed=clips.cupKeys.at(t-.037*gate(t,.15,.24,.49,.65)),up=s>0?delayed.upL:upR,close=s>0?delayed.cupL:cupR,spec=s>0?cfg[3].armL:cfg[3].armR
     const off=armIds(s)
     arm(s,[s*1.17,11.96+.5*up,2.36],[s*.54,-1,.73],[-s*.47,.94,-.18],[s*.32,.15,-1],.88,{roll:-s*20,twist:s*35})
     resetArms[s>0?0:1](1-up)
     const mid=snap(off)
     arms(s,{...spec,curl:[[1.055,1.54,1.28],1.5,1.5,1.43],dir:[s*(s>0?.86:.91),1,-.57],pole:[s*.18,-1,1.35]},chin.clone().add(v(s*(.215+.31*(1-close))-.059,-.56-.12*(1-close)+(s>0?.046:-.026)-.061*(1-settle),(s>0?.8:.655)+.34*(1-close))))
     const wrist=B[s>0?37:70]
     wrist.rotateX(-10*r);wrist.rotateY(s*4*r);wrist.rotateZ(-s*4*r)
     helper(s>0?38:71,s>0?37:70,.55)
     mid(1-close)
     B[s>0?331:335].rotateZ(.19*lag+.041*breath)
   }
   const shut=blink(t,.165,.183)+blink(t,1.895,.17)
   rig.expressions(.47*shut,.13-.06*eye,.38+.51*smile,0,.53*shut,.074*smile*(1-shut))
 }
 // For a fixed, identity-bound mesh, only the Y row of the skinning
 // matrix contributes to ground height. Reuse one matrix per influencing
 // joint, preserving all (including secondary) weights and their order.
 const jointRows=new Map()
 const solePoints=sets.boots.map(j=>{
   const terms=[]
   for(let k=0;k<4;k++){
     const w=attrs.skinWeight.array[4*j+k]
     if(!w)continue
     const i=attrs.skinIndex.array[4*j+k]
     if(!jointRows.has(i))jointRows.set(i,new T.Matrix4())
     terms.push({row:jointRows.get(i).elements,w})
   }
   return {p:v().fromBufferAttribute(attrs.position,j),terms}
 })
 function grounded(sampleTime){
   for(const [i,m] of jointRows){
     B[i].updateWorldMatrix(true,false)
     m.multiplyMatrices(B[i].matrixWorld,model.skeleton.boneInverses[i])
   }
   let low=Infinity
   for(const {p,terms} of solePoints){
     let y=0
     for(const {row,w} of terms)y+=w*(row[1]*p.x+row[5]*p.y+row[9]*p.z+row[13])
     low=Math.min(low,y)
   }
   B[10].position.y-=low*(1-gate(sampleTime,1.758,1.951,8.09,8.316))
 }

 // Clip-specific posing, independent of the transition and idle clock.
 const samplers={
   seat(t){
     sit(t)
     if(t<1.951||t>8.09)grounded(t)
     return gate(t,2.09,3.09,7.08,7.89)
   },
   guard,walk,flower:cup,
   show(t){
     show(t>=1.08&&t<=3.13?1.08:t)
     const {body,smile}=clips.show.at(t)
     const face=model.morphTargetInfluences
     for(let j=0;j<face.length;j++)face[j]-=body*(1-smile)*origFace[j]
   }
 }

 // Blend against live idle in local bone space. An upper-body action
 // can keep the same stance for its entire duration.
 const lowerBody=[10,11,...all.slice(42,55),...all.slice(75,88)]
 const idlePose=B.map(b=>({p:b.position.clone(),q:b.quaternion.clone()}))
 const idleFace=model.morphTargetInfluences.slice()
 function savePose(ids){
   for(const i of ids){
     idlePose[i].p.copy(B[i].position)
     idlePose[i].q.copy(B[i].quaternion)
   }
 }
 function mixPose(ids,a){
   for(const i of ids){
     B[i].position.lerp(idlePose[i].p,a)
     B[i].quaternion.slerp(idlePose[i].q,a)
   }
 }
 function evaluate(id,time,options){
   const {weight,breathTime,faces,blink:extraBlink}=options
   const clip=clips[id]
   opac(0)
   const face=model.morphTargetInfluences
   if(weight<1||clip.keepStance){
     idleAt(breathTime,true)
     grounded(0)
     if(extraBlink){
       // Close only what the recorded blink has left open.
       const extra=extraBlink*clamp(1-face[0]-face[4])
       face[0]+=extra*.49
       face[4]+=extra*.51
     }
     if(!weight){restingLastFrame=true;return 0}
     savePose(weight<1?all:lowerBody)
     if(weight<1){
       faces.render(model,Math.min(1,face[0]+face[4]),()=>{
         for(let i=0;i<face.length;i++)idleFace[i]=face[i]
       })
     }
   }
   restingLastFrame=false
   const follow=samplers[id](clip.source?.(time)??time)
   if(clip.keepStance)mixPose(lowerBody,1)
   if(weight<1){
     mixPose(all,1-weight)
     for(let j=0;j<face.length;j++)face[j]=mix(idleFace[j],face[j],weight)
     grounded(0)
   }
   return options.follow===false?0:(follow??0)
 }
 return {ctx,landing,flight,evaluate}
}
