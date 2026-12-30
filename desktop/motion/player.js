// A time cursor in seconds. The host owns requestAnimationFrame and rendering.
// A nested loop lets a seated pet wait for an external release without a cut.
function createPlayer(duration,loop=null){
  if(!Number.isFinite(duration)||duration<=0)throw Error('Invalid duration')
  if(loop && (!Number.isFinite(loop[0])||!Number.isFinite(loop[1])||!(0<=loop[0]&&loop[0]<loop[1]&&loop[1]<=duration)))throw Error('Invalid hold')
  let t=0,playing=true,hold=false,rate=1
  function seek(seconds){
    if(!Number.isFinite(seconds))throw Error('Invalid seek')
    t=Math.max(0,Math.min(duration,seconds))
    if(hold&&t>=loop[1])hold=false
    return t
  }
  return {
    get time(){return t},get playing(){return playing},get holding(){return hold},
    get speed(){return rate},
    speed(value){
      if(!Number.isFinite(value)||value<=0)throw Error('Invalid rate')
      rate=value
    },
    play(value=true){playing=!!value},
    seek,
    hold(value=true){
      if(value&&!loop)throw Error('Missing hold interval')
      hold=!!value
      if(hold&&t>=loop[1])t=loop[0]
    },
    // Release at the next matching boundary so the pose is continuous.
    release(){hold=false;playing=true},
    advance(seconds){
      if(!Number.isFinite(seconds)||seconds<0)throw Error('Invalid step')
      if(!playing||!seconds)return t
      const next=t+rate*seconds
      if(hold&&next>=loop[1])t=loop[0]+(next-loop[0])%(loop[1]-loop[0])
      else t=next%duration
      return t
    }
  }
}
if(typeof module!=='undefined')module.exports=createPlayer
