function desktopView(demo){
 const {T,camera,scene,rig,renderer,canvas}=demo.ctx
 const axis=new T.Vector3(),center=new T.Vector3()
 const rad=Math.PI/180
 // T02 at 20 degrees: the plane through the head is 41.87 units from the lens.
 const headDepth=41.87, halfHeight=headDepth*10/44
 // Pan along the jumps to keep both the hair and the shield rim inside the
 // transparent window. Offsets are fractions of half the viewport height.
 const seatPan=Motion.curve([[0,0],[1.38,0],[1.72,-.115],[1.77,-.1],
   [1.8,-.075],[1.95,.14],[2.25,.301],[2.71,.326],[6.71,.326],
   [7.17,.282],[7.4,.082],[7.52,-.068],[7.61,-.106],[7.98,0],[9.3,0]])
 function frame(id,t,pitch,w,h,options){
   const seat=id==='seat',guard=id==='guard'
   const a=pitch*rad,b=(options.yaw||0)*rad
   axis.set(Math.cos(a)*Math.sin(b),Math.sin(a),Math.cos(a)*Math.cos(b))
   const z=seat?demo.landing*demo.flight(clips.seat.source(t)):0
   // Retain the approved shield perspective only while hiding. Match the
   // focal length to distance so the character's projected scale stays fixed.
   const cover=guard?Motion.gate(t,.45,.93,2.32,2.89):0
   center.set(0,8.9-1.3*cover,z+.55*cover)
   const head=rig.pos(16);head.y+=.98
   const offset=head.sub(center).dot(axis)
   const side=Motion.rise(Math.abs(b),0,Math.PI/2)
   const depth=Motion.mix(headDepth,19.2-offset,cover*(1-side))
   camera.position.copy(center).addScaledVector(axis,depth+offset)
   camera.rotation.set(-a,b,0,'YXZ')
   const extent=options.extent||1
   camera.fov=2*Math.atan(halfHeight*extent/depth)/rad;camera.aspect=w/h
   camera.updateProjectionMatrix()
   const shift=seat?seatPan(t):.09*cover
   camera.projectionMatrix.elements[9]=-shift/extent-(options.pan||0)
   camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
   if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false)
   const draw=()=>renderer.render(scene,camera)
   if(options.weight===0&&options.faces){
     const face=demo.ctx.model.morphTargetInfluences
     options.faces.render(demo.ctx.model,Math.min(1,face[0]+face[4]),draw)
   }else draw()
   return pitch
 }
 return (id,t,pitch,w,h,options)=>{
   const follow=demo.evaluate(id,t,options)
   return frame(id,t,Motion.mix(pitch,2,follow),w,h,options)
 }
}
