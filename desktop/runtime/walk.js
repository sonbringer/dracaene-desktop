function makeWalk(ctx,sets){
 const {T,rig,renderer,model,scene,camera,canvas,flower,bones:B}=ctx
 const {rise,gate,blink,mod,mix,clamp}=Motion
 const {pos,rest,place,helper,reach,vec:v}=rig
 const tau=Math.PI*2,rad=Math.PI/180,quat=(x,y,z)=>new T.Quaternion().setFromEuler(new T.Euler(x*rad,y*rad,z*rad,'YXZ'))
 const rot=(i,...x)=>B[i].quaternion.copy(quat(...x))
 const skirt=B.map((_,i)=>i).filter(i=>B[i].parent===B[13]&&B[i].name.includes('Skirt'))
 rig.pose(2)
 const initial=B.map(b=>[b.position.clone(),b.quaternion.clone()])
 function reset(){
  B.forEach((b,i)=>{b.position.copy(initial[i][0]);b.quaternion.copy(initial[i][1])})
  model.morphTargetInfluences.fill(0);flower.visible=false
 }
 // Roll the actual sole over a virtual conveyor. For unit radians, the
 // contacting vertex's depth derivative equals its vertical coordinate.
 // Integrating the opposite velocity holds successive heel and toe contacts
 // against the same belt even when the supporting vertex changes.
 function measure(indices,ankle){
   const pts=indices.map(i=>v().fromBufferAttribute(model.geometry.attributes.position,i).sub(rest[ankle]))
   const h=[],travel=[0]
   for(let i=0;i<=430;i++){
     const beta=(-20+i/5)*rad,c=Math.cos(beta),s=Math.sin(beta)
     h[i]=-Math.min(...pts.map(p=>p.y*c-p.z*s))
     if(i)travel[i]=travel[i-1]+rad*(h[i]+h[i-1])/10
   }
   const sample=(a,x)=>{const k=clamp(5*(x+20),0,a.length-1.001),i=Math.floor(k);return mix(a[i],a[i+1],k-i)}
   return {height:a=>sample(h,a),distance:a=>sample(travel,a)-sample(travel,-13)}
 }
 const soles=[measure(sets.leftFoot,52),measure(sets.rightFoot,85)]
 const N=640
 function soften(get,width){
   const d=Math.ceil(N*width*3),table=Array.from({length:N},(_,i)=>get(i/N))
   const w=Array.from({length:2*d+1},(_,i)=>Math.exp(-.5*((i-d)/(N*width))**2))
   const total=w.reduce((a,b)=>a+b)
   const y=table.map((_,i)=>w.reduce((s,f,j)=>s+f*table[mod(i+j-d,N)],0)/total)
   return t=>{
     const n=t*N,k=Math.floor(n),f=n-k
     const [a,b,c,d]=[-1,0,1,2].map(i=>y[mod(k+i,N)])
     return b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)))
   }
 }
 const base=clips.walk
 const at=u=>base.at(u*base.period)
 const filter=(k,width)=>soften(u=>at(u)[k],width)
 const pitch=filter('pitch',.024),side=filter('out',.024),gap=filter('gap',.018)
 const lean=filter('lean',.038),lift=filter('lift',.03),twist=filter('twist',.028),open=filter('open',.035)
 const speed=10.14,yaw=2.6
 function belt(u,s){
   const distance=soles[s>0?0:1].distance(pitch(u))
   return {x:s*(.274+distance*Math.sin(rad*yaw)),z:2.29+distance*Math.cos(rad*yaw)-speed*u}
 }
 function legPath(s){
   const shoe=soles[s>0?0:1]
   // Join the reverse velocity of the support track at both ends.
   // Let the shin unfold while the toe is still close to the floor.
   const release=38/64,touch=1
   const velocity=u=> (belt(u+.00005,s).z-belt(u-.00005,s).z)/.0001
   const swing=soften(u=>{
     if(u<=release)return belt(u,s).z
     const h=(u-release)/(touch-release),f=1-h
     const start=belt(release,s).z,end=belt(0,s).z
     const z=start+(end-start)*h*h*(3-2*h)+(touch-release)*h*f*(velocity(release)*f-velocity(0)*h)
     return z-8*h*h*f*f-1.4*Math.sin(tau*h)*h*f
   },.023)
   const pathY=soften(u=>shoe.height(pitch(u))+gap(u),.031)
   const foot=u=>{
     u=mod(u,1)

     const a=pitch(u),floor=shoe.height(a)
     const h=gate(u,.584,.68,.90,.998)
     const z=swing(u)
     const x=s*(.274+side(u)*.657+Math.sin(rad*yaw)*shoe.distance(a))
     const y=floor+.004+h*Math.max(0,pathY(u)-floor)
     return {target:v(x,y,z),yaw:s*(yaw-4.8*gate(u,.627,.776,.87,.984)),pitch:a,u}
   }
   return foot
 }
 const paths=[legPath(1),legPath(-1)]
 const length=rest[47].distanceTo(rest[49])+rest[49].distanceTo(rest[52])
 function pelvis(t){
   B[10].position.copy(initial[10][0]);B[10].position.x+=.354*lean(t)
   rot(11,.8,-8.75*twist(t),-2.6*lean(t-.024))
   B[42].position.x=.93;B[75].position.x=-.93
 }
 reset()
 const above=soften(t=>{
   pelvis(t)
   let bound=.068+lift(t)
   for(let i=0;i<2;i++){
     const p=pos(i?80:47),f=paths[i](t+i*.5).target
     const y=f.y+Math.sqrt((length-.031)**2-(f.x-p.x)**2-(f.z-p.z)**2)-p.y
     bound=.5*(bound+y-Math.hypot(bound-y,.066))
   }
   return bound
 },.028)
 return function walk(t){
   reset()
   const clip=clips.walk
   const u=clip.phase(t),a=u*tau,l=t/clip.duration*tau
   const height=above(u)-.021
   const weight=lean(u),drag=lean(u-.049),breath=Math.sin(l-.53)
   pelvis(u)
   B[10].position.y+=height
   // Allow the sternum to travel with the load, then settle. The spine and
   // pelvis are siblings here. Preserve a smaller, later motion in the head.
   B[12].position.add(v(-.354*weight+.208*drag,-.22*height+.021*breath,.03*Math.cos(2*a-.27)))
   rot(12,.72+.47*Math.sin(2*a-.38),-.8+2.8*twist(u-.047),.93*drag)
   rot(14,-.74-.39*breath+.42*Math.sin(2*a-1.27),-.3+1.65*twist(u-.077),.48*lean(u-.089))
   B[14].position.y+=.033*breath+.051*Math.sin(2*a-2.59)
   const tilt=1.03-.67*lean(u-.041)+.37*Math.sin(l-1)
   const look=-3.3-.56*Math.sin(2*a-1.15)-.28*breath
   const faceYaw=1.1-3.68*twist(u-.043)+.54*Math.sin(l)
   rot(15,.3*look,.34*faceYaw,.25*tilt);rot(16,.7*look,.66*faceYaw,.75*tilt)
   rot(18,-.4,-1.7,0);rot(20,1.5,-1.6,0)
   for(let i=0;i<2;i++){
     const o=i?33:0,s=i?-1:1,j=u+i*.5
     const f=paths[i](j)
     const drawKnee=gate(f.u,.554,.692,.821,.959)
     reach(47+o,49+o,52+o,f.target,v(s*(-.135-.117*drawKnee),0,1))
     place(52+o,quat(f.pitch,f.yaw,0));helper(51+o,49+o,.5);helper(53+o,52+o,.5)
     // A modest widening of both palms on the passing frame. The hands
     // trail the shoulders, then fall a little closer to the skirt.
     const hand=open(j-.026)-.48,armSwing=twist(j-.065)
     B[23+o].position.y+=s*.094+.041*lean(j-.027)
     B[26+o].quaternion.premultiply(quat(4.35*armSwing-.98,0,s*(2.94+6.8*hand+.45*breath+.74*lean(j-.061))))
     B[31+o].rotateX(-.041*Math.cos(tau*(j-.089)))
     B[31+o].rotateY(s*.024*Math.sin(tau*(j-.1)))
     B[37+o].rotateX(.073*twist(j-.128))
     B[37+o].rotateZ(s*(.15+.21*(open(j-.066)-.5)+.04*lean(j-.108)))
     helper(41+o,26+o,.5);helper(36+o,31+o,.5);helper(38+o,37+o,.55)
     const hair=B[i?335:331]
     hair.rotateX(rad*3.1*Math.sin(2*a-1.73))
     hair.rotateZ(rad*(2.67*lean(u-.142)+s*2.2*Math.sin(2*a-1.67)))
     hair.rotateY(rad*2.37*twist(u-.142))
   }
   for(const i of skirt){
     const s=Math.sign(rest[i].x),front=rise(rest[i].z,-.25,.79)
     const step=.5+.5*s*twist(u-.041)
     B[i].rotateX(-front*(.065+.24*step)+.033*s*twist(u-.079))
     B[i].rotateZ(.064*lean(u-.019)+s*.041*(open(u-.05)-.5))
     B[i+4].rotateY(.072*Math.sin(a-.85))
     B[i+4].rotateZ(.043*lean(u-.093))
     B[i+8].rotateX(.036*Math.sin(2*a-1.22))
   }
   const shut=blink(t,2.18,.181)
   rig.expressions(.45*shut,.045,.26+.043*breath,0,.55*shut,0)
 }
}
