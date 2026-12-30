// An input chooses a motion by stable ID. Menus are derived from the same
// routing table, so a selectable action never needs a second copy of a clip.
function createTriggers(config, actions, random = Math.random) {
  const {auto, headPat, manual, shortcut} = config
  const lookup = id => {
    if (typeof id !== 'string' || !Object.hasOwn(actions,id)) throw Error('未登记动作 '+id)
    return actions[id]
  }
  if (!auto || ![auto.pool,headPat,manual].every(Array.isArray)) throw Error('动作列表格式有误')
  const range=auto.intervalSeconds
  if (!Array.isArray(range) || range.length!==2 || !range.every(Number.isFinite) ||
      range[0]<1 || range[1]<range[0]) throw Error('请检查自动动作的间隔秒数')
  const groups=[manual,headPat,auto.pool]
  for (const group of groups) {
    if (new Set(group).size!==group.length) throw Error('同组动作重复')
    group.forEach(lookup)
  }
  for (const id of [...auto.pool,...headPat]) {
    if (lookup(id).persistent || manual.includes(id) || id===shortcut)
      throw Error('持续动作和专属菜单动作不能随机触发')
  }
  if (!lookup(shortcut).toggle) throw Error('快捷动作需要支持收回')
  const entry=id=>({id,title:lookup(id).name})
  const menu={
    shortcut:{...entry(shortcut),release:lookup(shortcut).toggle},
    items:[...new Set(groups.flat())].filter(id=>id!==shortcut).map(entry)
  }
  let remaining
  const reset=()=>{remaining=range[0]+(range[1]-range[0])*random()}
  const pick=pool=>pool.length ? pool[Math.floor(random()*pool.length)] : null
  reset()
  return {
    menu, reset,
    canSelect:id=>id===shortcut||menu.items.some(e=>e.id===id),
    headPat(){reset();return pick(headPat)},
    advance(dt,idle){
      if (!idle || !auto.pool.length) return null
      remaining-=dt
      if (remaining>0) return null
      reset()
      return pick(auto.pool)
    }
  }
}
if(typeof module!=='undefined')module.exports=createTriggers
