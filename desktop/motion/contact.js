// Piecewise triangle height field of a rigid prop in its supported pose.
// Query the actual skinned vertices, so the skeleton pivot is never used as a seat.
function supportSurface(T,mesh,cell=.4){
  if(!Number.isFinite(cell)||cell<=0)throw Error("Invalid grid cell")
  mesh.updateWorldMatrix(true,false)
  const {position}=mesh.geometry.attributes, ids=mesh.geometry.index?.array
  const pts=Array.from({length:position.count},(_,k)=>new T.Vector3().fromBufferAttribute(position,k).applyMatrix4(mesh.matrixWorld))
  const grid=new Map(),ix=x=>Math.floor(x/cell)
  for(let k=0;k<(ids?.length||pts.length);k+=3){
    const [a,b,c]=[0,1,2].map(j=>pts[ids?ids[k+j]:k+j])
    const u=b.x-a.x,v=b.z-a.z,w=c.x-a.x,h=c.z-a.z,det=u*h-v*w
    if(Math.abs(det)<1e-9)continue
    const f=(x,z)=>{
      const alpha=((x-a.x)*h-(z-a.z)*w)/det,beta=((z-a.z)*u-(x-a.x)*v)/det
      return alpha>=-1e-6&&beta>=-1e-6&&alpha+beta<=1.000001?a.y+alpha*(b.y-a.y)+beta*(c.y-a.y):-Infinity
    }
    for(let x=ix(Math.min(a.x,b.x,c.x));x<=ix(Math.max(a.x,b.x,c.x));x++)
    for(let z=ix(Math.min(a.z,b.z,c.z));z<=ix(Math.max(a.z,b.z,c.z));z++){
      const id=x+','+z
      if(!grid.has(id))grid.set(id,[])
      grid.get(id).push(f)
    }
  }
  const height=(x,z)=>{
    let top=-Infinity
    for(const f of grid.get(ix(x)+','+ix(z))||[])top=Math.max(top,f(x,z))
    return top
  }
  function measure(skinned,vertices){
    skinned.updateMatrixWorld(true)
    let min=Infinity,near=0,below=0,tested=0,worst=null
    const p=new T.Vector3()
    for(const i of vertices){
      skinned.applyBoneTransform(i,p.fromBufferAttribute(skinned.geometry.attributes.position,i)).applyMatrix4(skinned.matrixWorld)
      const gap=p.y-height(p.x,p.z)
      if(!Number.isFinite(gap))continue
      tested++
      if(gap<min){min=gap;worst=p.toArray()}
      if(Math.abs(gap)<.075)near++
      if(gap<-.05)below++
    }
    return {min:tested?min:null,near,below,tested,worst}
  }
  return {height,measure,ground:pts.reduce((m,p)=>Math.min(m,p.y),Infinity)}
}
if(typeof module!=='undefined')module.exports=supportSurface
