function createRig(T,bones,model,stand,base,idle,settings){
 const vec=(...a)=>new T.Vector3(...a), Q=()=>new T.Quaternion(), rad=Math.PI/180
 const pos=i=>bones[i].getWorldPosition(vec())
 const origin=bones.map(b=>b.position.clone()),rest=bones.map((_,i)=>pos(i))
 const reset=()=>{bones.forEach((b,i)=>{b.position.copy(origin[i]);b.rotation.set(0,0,0,'XYZ')});model.morphTargetInfluences.fill(0)}
 const axis=(a,b)=>Q().setFromUnitVectors(a.clone().normalize(),b.clone().normalize())
 const place=(i,q)=>bones[i].quaternion.copy(bones[i].parent.getWorldQuaternion(Q()).invert().multiply(q))
 function basis(direction,thumb){
   const x=direction.clone().normalize(),z=vec().crossVectors(x,thumb).normalize(),y=vec().crossVectors(z,x)
   return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z))
 }
 const bind=(a,b)=>rest[b].clone().sub(rest[a])
 const turn=(i,a)=>bones[i].rotation.set(...a.map(x=>x*rad))
 const skirtRoots=[131,147,163,175,187,203,215]
 const helper=(i,k,r)=>bones[i].quaternion.identity().slerp(bones[k].quaternion,r)
 function reach(a,b,c,target,pole,roll=0){
    const u=bind(a,b),l=bind(b,c),goal=target.clone().sub(pos(a)),d=goal.length()
    const dir=goal.normalize(),out=pole.clone().projectOnPlane(dir).normalize()
    const dist=T.MathUtils.clamp(d,Math.abs(u.length()-l.length())+.003,u.length()+l.length()-.00001)
    const s=(u.lengthSq()-l.lengthSq()+dist*dist)/(2*dist)
    const upper=dir.clone().multiplyScalar(s).addScaledVector(out,Math.sqrt(Math.max(0,u.lengthSq()-s*s)))
    const lower=dir.clone().multiplyScalar(dist).sub(upper)
    let qa=axis(u,upper)
    if(roll)qa.premultiply(Q().setFromAxisAngle(upper.clone().normalize(),roll*rad))
    place(a,qa)
    const qb=axis(l.clone().applyQuaternion(qa),lower).multiply(qa)
    place(b,qb)
    return {upper,lower,qa,qb,d,dist}
 }
 const expressions=(...a)=>a.forEach((x,i)=>model.morphTargetInfluences[i]=x)
 function arms(s,p,w){
    const o=s>0?0:33, f=s>0?93:108, a=26+o,b=31+o,c=37+o
    turn(23+o,p.shoulder||[0,0,0])
    bones[23+o].position.copy(origin[23+o]).add(vec(...p.offset))
    const {upper,lower,qa,qb}=reach(a,b,c,w,vec(...p.pole),p.roll)
    helper(41+o,a,.5);helper(36+o,b,.5)
    for(const i of [28+o,41+o])bones[i].position.copy(origin[i])
    if(p.deltoid){
      bones[28+o].position.x+=s*p.deltoid*.78
      bones[28+o].position.y+=p.deltoid*.63
      bones[41+o].position.x+=s*p.deltoid*.38
    }
    const palmDirection=vec(...p.dir).normalize()
    const palm=basis(palmDirection,vec(...p.thumbDir)).multiply(basis(bind(c,f+5),vec(0,0,1)).invert())
    const twist=axis(bind(b,c).applyQuaternion(palm),lower).multiply(palm)
    if(p.twist)twist.premultiply(Q().setFromAxisAngle(lower.clone().normalize(),p.twist*rad))
    place(32+o,twist)
    for(let j=1;j<=3;j++)helper(32+o+j,32+o,j/4)
    place(c,palm);helper(c+1,c,.55)
    for(let i=0;i<4;i++){
     const k=f+i*3
     for(let j=0;j<3;j++){
       const curl=Array.isArray(p.curl[i])?p.curl[i][j]:p.curl[i]*[.72,1,.65][j]
       bones[k+j].rotation.set(0,j?0:s*(p.fan||[.025,0,-.03,-.07])[i],-s*curl)
     }
    }
    for(let i=0;i<3;i++)turn(f-3+i,p.thumb[i])
 }
 function pose(id){
    reset()
    if(id===2){stand(T,bones,idle);return}
    const cfg=settings[id]
    const b=JSON.parse(JSON.stringify(base))
    if(id===4) {
      Object.assign(b.spine,cfg.spine)
      Object.assign(b.left,cfg.legL);Object.assign(b.right,cfg.legR)
      b.skirt=cfg.skirt;b.tuck=cfg.tuck
    }
    stand(T,bones,b)
    if(id===4&&cfg.legR.toeLift){
      const leg=cfg.legR
      place(85,Q().setFromEuler(new T.Euler(-leg.toeLift*rad,leg.shoeYaw*rad,0,'YXZ')))
      helper(86,85,.5)
    }
    if(id===3){
      // The dress is parented to the spine. Keep the skirt roots fixed in world space.
      const q=skirtRoots.map(i=>bones[i].getWorldQuaternion(Q())),p=skirtRoots.map(pos)
      for(const [i,v] of Object.entries(cfg.spine))turn(+i,v)
      skirtRoots.forEach((i,j)=>{
        place(i,q[j]);bones[i].position.copy(bones[i].parent.worldToLocal(p[j]))
      })
    }
    const chin=vec(0,14.54,.60).sub(rest[16]).applyQuaternion(bones[16].getWorldQuaternion(Q())).add(pos(16))
    for(const s of [1,-1]){
     const arm=cfg[s>0?'armL':'armR']
     arms(s,arm,vec(...arm.wrist).add(id===3?chin:vec()))
    }
    expressions(...cfg.face)
    model.updateMatrixWorld(true)
 }
 return {arms,reset,pose,expressions,reach,helper,place,vec,skirtRoots,pos,rest}
}
