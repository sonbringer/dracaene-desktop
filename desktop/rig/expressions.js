// PMX vertex morphs. Each preset is a set of weights, not a new animation.
// The first four slots are the legacy desktop channels; the motion player
// also reserves slots 4–7. Bind everything else by name.
const PetFaces=(()=>{
  const presets=[
    ['default','默认（自然待机）',null],
    ['neutral','平静',{}],
    ['smile','微笑',{'にこり':.68,'口角上げ':.82}],
    ['happy','眯眼笑',{'笑い':1,'にこり':.6,'口角上げ':.86,'ワ':.42}],
    ['wink','单眼笑',{'ウィンク右':1,'にこり':.5,'口角上げ':.88,'ワ':.15}],
    ['smirk','歪嘴笑',{'口角上げ左':1,'口角上げ右':.08,'じと目':.27}],
    ['surprise','惊讶',{'びっくり':.69,'あ':.43}],
    ['sad','委屈',{'悲しむ':.73,'悲し':.83,'口角下げ':.55}],
    ['angry','生气',{'怒り':.96,'じと目':.28,'口角下げ':.73}],
    ['unimpressed','无语',{'じと目':.91,'口角下げ':.18}]
  ]
  const eyes=new Set(['笑い','じと目','ウィンク右','びっくり','悲しむ'])
  const names=[...new Set(presets.flatMap(([, ,weights])=>Object.keys(weights||{})))]
  function create(channels){
    const available=presets.filter(([, ,weights])=>Object.keys(weights||{}).every(k=>channels.includes(k)))
    const items=available.map(([id,title])=>({id,title}))
    let current=available[0]
    function select(id){
      const next=available.find(p=>p[0]===id)
      if(!next)return false
      current=next
      return true
    }
    const saved=new Float64Array(channels.length)
    // Restore the underlying animation even if the renderer exits early.
    function render(model,blink,draw){
      const weights=current[2]
      if(!weights)return draw()
      const face=model.morphTargetInfluences
      saved.set(face)
      face.fill(0)
      face[0]=blink
      for(const [key,strength] of Object.entries(weights)){
        face[channels.indexOf(key)]=strength*(eyes.has(key)?1-blink:1)
      }
      try{return draw()}finally{saved.forEach((v,i)=>face[i]=v)}
    }
    return {items,select,render,get selected(){return current[0]}}
  }
  return {names,create}
})()
if(typeof module!=='undefined')module.exports=PetFaces
