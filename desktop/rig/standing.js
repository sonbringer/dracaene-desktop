// KP-001. Pose a fresh bind skeleton once. R1 uses wrist targets, R2 uses offsets.
// No animation, additive expression or change to the source rig.
function stand(T,bones,pose){
  const v=(...xyz)=>new T.Vector3(...xyz)
  const q=()=>new T.Quaternion()
  const rot=(i,d)=>bones[i].rotation.set(...d.map(T.MathUtils.degToRad))
  const pos=i=>bones[i].getWorldPosition(v())
  const world=(i,to)=>bones[i].quaternion.copy(bones[i].parent.getWorldQuaternion(q()).invert().multiply(to))
  const fromTo=(a,b)=>q().setFromUnitVectors(a.clone().normalize(),b.clone().normalize())
  const frame=(forward,thumb)=>{
    const x=forward.clone().normalize(),z=v().crossVectors(x,thumb).normalize()
    return q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,v().crossVectors(z,x),z))
  }
  const rest=bones.map((_,i)=>pos(i))
  const delta=(i,j)=>rest[j].clone().sub(rest[i])
  for(const [i,d] of Object.entries(pose.spine)) rot(i,d)
  if(pose.skirt)for(const [i,b] of bones.entries())if(b.parent===bones[13] && b.name.includes("Skirt")){
    const [x,y,z]=pose.skirt
    rot(i,[x,y,z-(pose.tuck||0)*b.position.x])
  }
  for(const s of [1,-1]){
    const P=s>0?pose.left:pose.right
    const o=s>0?0:33,f=s>0?93:108
    const [shoulder,arm,elbow,hand,leg,knee,foot]=[23,26,31,37,47,49,52].map(i=>i+o)
    if(P.hipOffset)bones[42+o].position.add(v(...P.hipOffset))
    rot(leg,P.thigh);rot(knee,P.knee)
    bones[51+o].quaternion.slerp(bones[knee].quaternion,.5)
    world(foot,q().setFromAxisAngle(v(0,1,0),T.MathUtils.degToRad(P.shoeYaw)))
    bones[53+o].quaternion.slerp(bones[foot].quaternion,.5)
    rot(shoulder,P.shoulder)
    bones[shoulder].position.add(v(...P.shoulderOffset))
    const u=delta(arm,elbow),l=delta(elbow,hand)
    // R2 uses the lateral and depth offsets of the relaxed upper arms and
    // forearms. Preserve the two segment lengths as the hands move apart.
    let upper,lower
    if(P.upper){
      const down=([x,z],segment)=>{
        const dy2=segment.lengthSq()-x*x-z*z
        if(dy2<=0)throw Error('手臂目标超过骨长')
        return v(x,-Math.sqrt(dy2),z)
      }
      upper=down(P.upper,u)
      lower=down(P.lower,l)
    }else{
      const target=v(...P.wrist).sub(pos(arm))
      const d=target.length()
      if(d>u.length()+l.length()||d<=Math.abs(u.length()-l.length()))throw Error("腕部目标超出手臂可达范围")
      const axis=target.normalize(),pole=v(s,-.03,-.24).projectOnPlane(axis).normalize()
      const a=(u.lengthSq()-l.lengthSq()+d*d)/(2*d)
      upper=axis.clone().multiplyScalar(a).addScaledVector(pole,Math.sqrt(u.lengthSq()-a*a))
      lower=axis.clone().multiplyScalar(d).sub(upper)
    }
    const qa=fromTo(u,upper)
    if(P.armRoll)qa.multiply(q().setFromAxisAngle(u.clone().normalize(),T.MathUtils.degToRad(P.armRoll)))
    world(arm,qa)
    bones[41+o].quaternion.slerp(bones[arm].quaternion,.5)
    // Correct only the shoulder skin helpers where the arm meets the dress.
    if(P.deltoid){
      bones[28+o].position.x+=s*P.deltoid*.78
      bones[28+o].position.y+=P.deltoid*.63
      bones[41+o].position.x+=s*P.deltoid*.38
    }
    // The elbow connects to the twist chain. Distribute roll over its skin helpers.
    const fore=fromTo(l.clone().applyQuaternion(qa),lower).multiply(qa)
    world(elbow,fore)
    bones[36+o].quaternion.slerp(bones[elbow].quaternion,.5)
    const goal=v(...P.fingers).normalize()
    const thumb=P.upper?v(0,0,1):v(s*goal.y,-s*goal.x,P.thumbZ)
    const palm=frame(goal,thumb).multiply(frame(delta(hand,f+5),v(0,0,1)).invert())
    if(P.palm)palm.premultiply(q().setFromAxisAngle(goal,T.MathUtils.degToRad(P.palm)))
    const desired=fromTo(l.clone().applyQuaternion(palm),lower).multiply(palm)
    if(P.twist)desired.premultiply(q().setFromAxisAngle(lower.clone().normalize(),T.MathUtils.degToRad(P.twist)))
    world(32+o,desired)
    for(let k=1;k<=3;k++)bones[32+o+k].quaternion.slerp(bones[32+o].quaternion,k*.25)
    world(hand,palm)
    bones[38+o].quaternion.slerp(bones[hand].quaternion,.55)
    for(let i=0;i<4;i++)for(let j=0;j<3;j++)
      bones[f+i*3+j].rotation.z=-s*P.curl[i]*[.82,1,.72][j]
    if(P.bend)for(let j=0;j<3;j++)bones[f+j].rotation.z=-s*P.bend[j]
    if(P.relax)for(let i=1;i<4;i++)bones[f+i*3].rotation.z-=s*P.relax
    if(P.thumb)rot(f-3,P.thumb)
    for(let i=0;i<4;i++)bones[f+i*3].rotation.y=s*[.082,.023,-.033,-.116][i]
    if(P.pinky)rot(f+9,P.pinky)
  }
}
if(typeof module!=='undefined')module.exports={stand}
