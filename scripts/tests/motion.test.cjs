const test=require('node:test')
const assert=require('node:assert/strict')
const T=require('three')
const Motion=require('../../desktop/motion/engine')
const createPlayer=require('../../desktop/motion/player')
const supportSurface=require('../../desktop/motion/contact')
const key=(at,n,kind='pose')=>({at,name:'sample '+at,kind,values:[n,n],evidence:'authored'})
const example={id:'sample',channels:['chest','wrist'],keys:[key(0,0),key(.2,.7,'breakdown'),key(.5,1),key(1,0)],delays:{wrist:.06}}
const close=(v,n,e=1e-7)=>assert.ok(Math.abs(v-n)<e,v+' ≠ '+n)
test('clips reject ambiguous data',()=>{
  for(const fields of [
    {id:''},{channels:['a','a']},{keys:[key(0,0),key(0,1)]},
    {keys:[key(0,0),key(.5,NaN)]},{delays:{extra:1}},
    {keys:[key(0,0),{...key(1,1),evidence:'unknown'}]},
    {keys:[key(0,0),key(1,1)],cycle:true}
  ])assert.throws(()=>Motion.compile({...example,...fields}))
})
test('the breakdown has nonzero continuous speed and no overshoot',()=>{
  const c=Motion.compile(example),h=1e-5
  const l=(c.at(.2).chest-c.at(.2-h).chest)/h, r=(c.at(.2+h).chest-c.at(.2).chest)/h
  assert.ok(l>.5);close(l,r,.001)
  for(let j=0;j<101;j++){
    const {chest}=c.at(j/100)
    assert.ok(chest>=0&&chest<=1)
    close(c.at(j/100+.06).wrist,chest)
  }
  close(c.at(.56).wrist,1)
  close(c.at(.2).chest,.7)
})
test('cyclic sampling works across a negative seek and after multiple laps',()=>{
  const c=Motion.compile({...example,cycle:true})
  for(const k of example.channels){
    close(c.at(-.1)[k],c.at(2.9)[k])
    close(c.at(0)[k],c.at(1)[k])
  }
  close(Motion.blink(.08,0),1)
  close(Motion.blink(.2,0),0)
})
test('audit catches invalid poses, frozen holds and open seams',()=>{
  assert.throws(()=>Motion.audit(1,t=>[1/(t-.5)]))
  assert.throws(()=>Motion.audit(1,t=>t?[1,2]:[1]))
  const audit=Motion.audit(1,t=>[Math.max(0,t-.5)])
  close(audit.stillSeconds,.5);close(audit.loopError,.5)
  const c=Motion.compile({...example,cycle:true})
  close(Motion.audit(1,t=>Object.values(c.at(t))).loopError,0)
})
test('transitions need no clip identity or hand-tuned keys',()=>{
  for(const d of [.09,.4,1,3,60]){
    const {weightAt,exit}=Motion.transition(d)
    close(weightAt(0),0)
    close(weightAt(d/2),1)
    close(weightAt(d),0)
    close(weightAt(d/2,exit/2),.5)
    close(weightAt(d/2,exit),0)
    const values=Array.from({length:101},(_,i)=>weightAt(i*d/100))
    assert(values.every((v,i)=>v>=0&&v<=1&&(!i||(i<=50?v>=values[i-1]:v<=values[i-1]))))
  }
  const {weightAt}=Motion.transition(4,[.1,3.9])
  close(weightAt(.1),1)
  close(weightAt(3.9),1)
  close(weightAt(.05),.5)
  close(weightAt(3.95),.5)
})
test('holding and releasing a sub-loop preserves its phase',()=>{
  const player=createPlayer(8,[2,6])
  player.hold();close(player.advance(11),3)
  player.play(false);close(player.advance(1),3)
  player.speed(.5);player.release();close(player.advance(7),6.5)
  close(player.advance(4),.5)
  player.seek(7);player.hold();close(player.time,2)
  assert.throws(()=>player.advance(-1));assert.throws(()=>player.speed(NaN))
  assert.throws(()=>createPlayer(8,[3,9]));assert.throws(()=>createPlayer(1).hold())
})
test('support uses the upper triangle in world coordinates and excludes empty space',()=>{
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,0,0,0,0,1,0,1,0,1,2,0,0,1,1],3))
  geo.setIndex([0,1,2,3,4,5])
  const prop=new T.Mesh(geo)
  prop.position.set(3,2,0)
  const surface=supportSurface(T,prop)
  close(surface.ground,2);close(surface.height(3.25,.25),3.25)
  assert.equal(surface.height(4,1),-Infinity)
  const dummy={geometry:geo,matrixWorld:new T.Matrix4().makeTranslation(3,3,0),applyBoneTransform:(i,p)=>p,updateMatrixWorld(){}}
  const check=surface.measure(dummy,[0,1,2])
  assert.equal(check.tested,3);assert.equal(check.near,2);assert.equal(check.below,1)
  assert.throws(()=>supportSurface(T,prop,0))
})
test('the public directory contains approved full-body entries and valid feature references',()=>{
  const entries=require('../../doc/motions.json').motions
  require('../motion/catalog.cjs').catalog(entries)
  for(const m of entries){
    assert.equal(m.scope,'full-body');assert.equal(m.status,'approved')
    assert.ok(Number.isFinite(m.defaultPitchDegrees)&&m.inspiration)
    if(m.type==='motion')assert.ok(Number.isFinite(m.durationSeconds) && m.durationSeconds>0)
  }
  const {features,behaviors}=require('../../doc/character.json')
  const ids=features.map(x=>x.id)
  for(const b of behaviors)assert.ok(b.features.every(id=>ids.includes(id)))
})
test('catalog follows direct and indirect reuse and shows affected trigger routes',()=>{
  const {catalog,report}=require('../motion/catalog.cjs')
  const entry=(id,ids=[])=>({id,type:'motion',revision:1,name:id,
    uses:ids.map(source=>({id:source,revision:1,mode:'partial',detail:'hand'}))})
  const entries=[entry('A'),entry('B',['A']),entry('C',['A']),entry('D',['B','C']),entry('E')]
  const {impact}=catalog(entries)
  assert.deepEqual(impact('A').map(item=>item.id),['B','C','D'])
  assert.deepEqual(impact('D'),[])
  assert.throws(()=>impact('unknown'))
  const output=report(entries,{headPat:['D'],manual:['E'],auto:{pool:['C']},shortcut:'B'},'A')
  for(const route of ['headPat','auto.pool','shortcut'])assert.ok(output.includes(route))
  assert.ok(!output.includes('manual'))
})
test('catalog rejects unresolvable dependencies and ambiguous revisions',()=>{
  const {catalog}=require('../motion/catalog.cjs')
  const pose={id:'P',type:'pose',revision:1,uses:[]}
  const ref={id:'P',revision:1,mode:'full',detail:'body'}
  const motion={id:'M',type:'motion',revision:2,uses:[ref]}
  for(const bad of [{id:'unknown'},{revision:2},{mode:'unknown'},{detail:''}]){
    assert.throws(()=>catalog([pose,{...motion,uses:[{...ref,...bad}]}]))
  }
  assert.throws(()=>catalog([pose,{...motion,uses:[ref,ref]}]))
  assert.throws(()=>catalog([pose,pose]))
  assert.throws(()=>catalog([{...pose,type:'invalid'}]))
  assert.throws(()=>catalog([{...pose,revision:0}]))
  assert.throws(()=>catalog([{...pose,uses:[{...ref,id:'M',revision:2}]},motion]))
})
test('the example and CLI include the trailing channel and never overwrite a take',()=>{
  const fs=require('node:fs'),path=require('node:path')
  const {init,check}=require('../motion/clip.cjs')
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'pet-clip-'))
  const file=path.join(dir,'sample.json')
  try{
    const result=check(path.join(__dirname,'../motion/focus.json'))
    close(result.endTime,.463)
    init('Example',file)
    const created=check(file)
    assert.equal(created.estimated.length,3)
    assert.throws(()=>init('Again',file),/EEXIST/)
    assert.equal(check(file).id,'Example')
  }finally{fs.rmSync(dir,{recursive:true})}
})
test('a trigger pool never selects a manual-only or persistent action',()=>{
  const triggers=require('../../desktop/motion/triggers')
  const actions={seat:{name:'seat',persistent:true,toggle:'stand'},walk:{name:'walk',persistent:true},
    cup:{name:'cup'},blink:{name:'blink'},nod:{name:'nod'}}
  const config={auto:{intervalSeconds:[2,4],pool:['blink','nod']},headPat:['cup','nod'],manual:['walk'],shortcut:'seat'}
  const p=triggers(config,actions,()=>.5)
  assert.deepEqual(p.menu.items.map(v=>v.id),['walk','cup','nod','blink'])
  assert.equal(p.advance(20,false),null)
  assert.equal(p.advance(2,true),null)
  assert.equal(p.advance(1,true),'nod')
  assert.equal(p.headPat(),'nod')
  assert.equal(p.canSelect('disabled'),false)
  assert.equal(triggers(config,actions,()=>0).headPat(),'cup')
  for(const id of ['walk','seat','disabled'])assert.throws(()=>triggers({...config,headPat:[id]},actions))
  assert.throws(()=>triggers({...config,auto:{intervalSeconds:[4,2],pool:[]}},actions))
  assert.equal(triggers({...config,headPat:[]},actions).headPat(),null)
})

test('idle face overrides preserve blink and restore the animation channels',()=>{
  const PetFaces=require('../../desktop/rig/expressions')
  const channels=['まばたき',...PetFaces.names]
  const faces=PetFaces.create(channels)
  const original=channels.map((_,i)=>i/20)
  const model={morphTargetInfluences:[...original]}
  const values=()=>model.morphTargetInfluences.slice()
  assert.deepEqual(faces.render(model,0,values),original)
  assert.ok(faces.select('surprise'))
  assert.equal(faces.select('missing'),false)
  assert.equal(faces.selected,'surprise')
  const closed=faces.render(model,1,values)
  assert.equal(closed[0],1)
  assert.equal(closed[channels.indexOf('びっくり')],0)
  assert.ok(closed[channels.indexOf('あ')]>0)
  assert.deepEqual(values(),original)
  assert.throws(()=>faces.render(model,0,()=>{throw Error('draw failed')}),/draw failed/)
  assert.deepEqual(values(),original)
  assert.ok(faces.select('default'))
  assert.deepEqual(faces.render(model,0,values),original)
  assert.equal(PetFaces.create(['まばたき']).select('smile'),false)
})
