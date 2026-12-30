// Only the host can read files. Every asset is requested from the selected
// directory by a relative name, without exposing paths to the renderer.
const motionMorphs=['まばたき','にこり','口角上げ','ワ','笑い','びっくり','口角上げ左','口角上げ右']
async function initialize(morphs,read){
 const T=THREE
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
 renderer.outputColorSpace=T.SRGBColorSpace
 const canvas=renderer.domElement
 document.getElementById('stage').appendChild(canvas)
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(30,1,1,180)
 const rounded=x=>Math.round(x*1e6)/1e6
 async function texture(file){
   const im=new Image()
   im.src='data:image/png;base64,'+await read(file)
   try{await im.decode()}catch{throw Error('贴图无法解码 '+file)}
   const tx=new T.Texture(im)
   tx.flipY=false
   tx.colorSpace=T.SRGBColorSpace
   tx.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy())
   tx.wrapS=tx.wrapT=T.RepeatWrapping
   tx.needsUpdate=true
   return tx
 }
 async function load(file,skinned){
   const raw=atob(await read(file))
   const bytes=new Uint8Array(raw.length)
   for(let i=0;i<bytes.length;i++)bytes[i]=raw.charCodeAt(i)
   const m=new PmxParser().parsePmx(bytes.buffer,true)
   const count=m.vertices.length
   if(count!==(skinned?33579:3840)||m.bones.length!==(skinned?563:5))throw Error('请选择原版模型目录')
   const geom=new T.BufferGeometry()
   const attr=(key,size,array)=>{geom.setAttribute(key,new T.BufferAttribute(array,size));return array}
   const pos=attr('position',3,new Float32Array(count*3))
   const normal=attr('normal',3,new Float32Array(count*3))
   const uv=attr('uv',2,new Float32Array(count*2))
   const indices=skinned&&attr('skinIndex',4,new Uint16Array(count*4))
   const weights=skinned&&attr('skinWeight',4,new Float32Array(count*4))
   m.vertices.forEach((v,i)=>{
     pos.set(v.position,i*3)
     normal.set(v.normal,i*3)
     uv.set(v.uv,i*2)
     if(!skinned)return
     const row=v.skinIndices.map((index,j)=>[index,v.skinWeights[j]]).filter(([idx,w])=>idx>=0&&w>.0001)
     const sum=row.reduce((s,[,w])=>s+w,0)
     row.forEach(([idx,w],j)=>{indices[4*i+j]=idx;weights[4*i+j]=w/sum})
   })
   if(skinned){
     geom.morphTargetsRelative=true
     geom.morphAttributes.position=morphs.map(k=>{
       const morph=m.morphs.find(v=>v.type===1&&v.name===k)
       if(!morph)throw Error('缺少表情通道 '+k)
       const arr=new Float32Array(count*3)
       for(const e of morph.elements)arr.set(e.position.map(rounded),e.index*3)
       const a=new T.BufferAttribute(arr,3)
       a.name=k
       return a
     })
   }
   // Three draws the opaque groups in material order before the transparent
   // pass. Join consecutive opaque runs with identical render state. Keep
   // each transparent layer separate for double-sided blending.
   const solid=[],layers=[]
   let cursor=0
   for(const part of m.materials){
     const alpha=part.diffuse[3],layer=part.name.endsWith('+')||alpha<1
     const name=m.textures[part.textureIndex]?.replaceAll('\\','/')
     const groups=layer?layers:solid
     const prior=groups[groups.length-1]
     if(layer||!prior||prior.name!==name||prior.alpha!==alpha){
       groups.push({name,layer,alpha,runs:[]})
     }
     groups[groups.length-1].runs.push([cursor,cursor+part.faceCount])
     cursor+=part.faceCount
   }
   const maps=new Map(),faces=new Uint16Array(m.faces.length*3)
   let next=0
   const materials=await Promise.all([...solid,...layers].map(async({name,alpha,layer,runs},i)=>{
     const start=next
     for(const [from,to] of runs){
       for(let j=from;j<to;j++){faces.set(m.faces[j].indices,next);next+=3}
     }
     geom.addGroup(start,next-start,i)
     if(name&&!maps.has(name))maps.set(name,texture(name))
     const material=new T.MeshBasicMaterial({
       map:name?await maps.get(name):null,side:T.DoubleSide,color:name?0xffffff:0x774652,
       alphaTest:layer?.012:.32,transparent:layer,depthWrite:!layer,
       polygonOffset:layer,polygonOffsetFactor:layer?-.5:0,polygonOffsetUnits:layer?-1:0,opacity:alpha
     })
     return material
   }))
   geom.setIndex(new T.BufferAttribute(faces,1))
   if(!skinned)return new T.Mesh(geom,materials)
   const model=new T.SkinnedMesh(geom,materials)
   const bones=[]
   for(const b of m.bones){
      const bone=new T.Bone()
      bone.name=b.name
      bone.position.fromArray(b.position.map(rounded))
      if(b.parentIndex>=0)bone.position.sub(new T.Vector3(...m.bones[b.parentIndex].position.map(rounded)))
      ;(b.parentIndex<0?model:bones[b.parentIndex]).add(bone)
      bones.push(bone)
   }
   model.bind(new T.Skeleton(bones))
   model.frustumCulled=false
   scene.add(model)
   return {model,bones}
 }
 const {model,bones}=await load('德蕾琪娜.pmx',true)
 const shield=await load('武器.pmx',false)
 const flower=new T.Group()
 flower.add(shield)
 shield.position.set(0,7.859,-.38)
 scene.add(flower)
 const rig=createRig(T,bones,model,stand,base,idle,cfg)
 return {T,model,bones,rig,flower,shield,scene,camera,canvas,renderer}
}
