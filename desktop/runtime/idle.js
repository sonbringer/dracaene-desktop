// The coefficients specify small changes to a single rest stance.
// Each channel is a true 3D local rotation or translation. Feet are IK constraints.
function idleRig(T,rig,bones,model){
 const {place,reach,helper,pos,skirtRoots,vec}=rig
 const unit=Math.PI/180
 const copy=bones.map(b=>[b.position.clone(),b.quaternion.clone()])
 const restore=()=>{for(const i of affected){let [p,q]=copy[i];bones[i].position.copy(p);bones[i].quaternion.copy(q)}}
 const affected=new Set([10,47,49,51,52,53,80,82,84,85,86])
 const init= [0,33].map(o=>({end:pos(52+o),q:bones[52+o].getWorldQuaternion(new T.Quaternion()),pole:pos(49+o).sub(pos(47+o))}))
 const channels=[]
 function channel(i,axis,sd){
  let indices=Array.isArray(i)?i:[i]
  for(let j of indices)affected.add(j)
  channels.push({indices,axis,sd})
 }
 const rot=(i,x,y,z)=>{for(let [k,s] of Object.entries({X:x,Y:y,Z:z}))if(s)channel(i,k,s*unit)}
 channel(10,'x',.066);channel(10,'z',.035)
 rot(11,.5,2.5,.6);rot(12,1,1.75,1.45);rot(14,1.4,2,.95)
 channel(14,'y',.022)
 rot(15,1,1.8,1.15);rot(16,1.7,2,1.9)
 for(let o of [0,33]){
   rot(23+o,.4,.8,.6);rot(26+o,1.3,1.8,1.65);rot(31+o,1.6,1.8,1.55);rot(37+o,3,4,5.4)
 }
 rot(skirtRoots,1.25,2.5,1.25)
 rot([147,163],1.2,1.25,.8);rot([187,203],1.2,1.25,.8)
 rot([139,155,169,181,195,209,221],1.45,1.8,1.25)
 for(const i of [331,335]){
   for(const k of ['x','y','z'])channel(i,k,k==='z'?.043:.07)
   rot(i,2.5,4.2,5)
 }
 rot([249,250],1,1,4)
 function set(values,blink=0){
   restore()
   for(let j=0;j<channels.length;j++){
     const {indices,axis,sd}=channels[j]
     for(const i of indices){
       if(axis===axis.toLowerCase())bones[i].position[axis]+=values[j]*sd
       else bones[i]['rotate'+axis](values[j]*sd)
     }
   }
   for(const o of [0,33]){
     const {end,q,pole}=init[o/33]
     const n=values[2+o/33]
     // Retain each knee's natural hinge plane as the pelvis shifts.
     const {upper}=reach(47+o,49+o,52+o,end,pole.clone().add(vec(n*.12,0,0)),0)
     place(52+o,q)
     for(const [a,b,r] of [[51,49,.5],[53,52,.5],[41,26,.5],[36,31,.5],[38,37,.55]])helper(a+o,b+o,r)
   }
   rig.expressions(.22*blink,0,.15,0,.78*blink,0)
 }
 for(const i of [36,38,41,69,71,74])affected.add(i)
 return {set,channels}
}
function driver(T,rig,bones,model,tracks){
 const motion=idleRig(T,rig,bones,model)
 return t=>{
   let i=Math.floor(t),r=t-i
   const a=tracks[i],b=tracks[(i+1)%120]
   motion.set(a.v.map((x,j)=>x+r*(b.v[j]-x)),a.b+r*(b.b-a.b))
 }
}
