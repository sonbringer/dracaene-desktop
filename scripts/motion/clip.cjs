const fs=require('node:fs')
const path=require('node:path')
const {compile,audit}=require('../../desktop/motion/engine')
function check(file){
  const spec=JSON.parse(fs.readFileSync(file,'utf8'))
  const c=compile(spec)
  const read=t=>Object.values(c.at(t))
  const result=audit(c.endTime,read)
  if(c.cycle&&result.loopError>1e-6)throw Error('Open cycle')
  return {id:c.id,keys:c.keys.length,duration:c.duration,endTime:c.endTime,
    cycle:c.cycle,estimated:c.keys.filter(k=>k.evidence==='estimated').map(k=>k.name),
    ...result}
}
function init(id,file){
  if(!/^[A-Za-z][A-Za-z0-9_-]*$/.test(id))throw Error('Use a short alphanumeric ID')
  const spec=JSON.parse(JSON.stringify(require('./focus.json')))
  spec.id=id
  for(const key of spec.keys)key.evidence='estimated'
  fs.mkdirSync(path.dirname(file),{recursive:true})
  fs.writeFileSync(file,JSON.stringify(spec,null,2)+'\n',{flag:'wx'})
}
if(require.main===module){
  try{
    const [op,...args]=process.argv.slice(2)
    if(op==='init'&&args.length===2)init(...args)
    else if(op!=='check'||args.length!==1)throw Error('clip.cjs init ID FILE | check FILE')
    console.log(JSON.stringify(check(args.at(-1)),null,2))
  }catch(e){console.error(e.message);process.exitCode=1}
}
module.exports={init,check}
