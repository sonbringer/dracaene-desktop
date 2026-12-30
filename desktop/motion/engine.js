// Values use seconds and model units. Sampling is absolute, including after a seek.
const Motion = (() => {
  const clamp = (x, a=0, b=1) => Math.max(a, Math.min(b, x))
  const mix = (a,b,x) => a+(b-a)*x
  const ease = x => (x=clamp(x),x*x*(3-2*x))
  const rise = (t,a,b) => ease((t-a)/(b-a))
  const gate = (t,a,b,c,d) => rise(t,a,b)*(1-rise(t,c,d))
  const blink = (t,start,d=.19) => gate(t,start,start+.38*d,start+.46*d,start+d)

  // Durations are in playback seconds. Leave the middle of short clips
  // and the complete hold interval at full strength, even on early release.
  function transition(duration,hold){
    const enter=Math.min(.26,duration/3,hold?.[0]??duration)
    const exit=Math.min(.32,duration/3,duration-(hold?.[1]??0))
    const weightAt=(t,stopping=0)=>{
      const start=enter>0?rise(t,0,enter):1
      const end=exit>0?rise(duration-t,0,exit)*(1-rise(stopping,0,exit)):1
      return start*end
    }
    return {exit,weightAt}
  }

  // Piecewise cubic Hermite. Neighbouring slopes give a continuous velocity
  // through a breakdown. A change of direction produces a soft extremum.
  function curve(points,{cycle=false}={}) {
    if (!Array.isArray(points)||points.length<2) throw Error('A track needs two keys')
    const x=points.map(p=>p[0]), y=points.map(p=>p[1]),last=x.length-1
    if (points.some(([a,b],i)=>!Number.isFinite(a)||!Number.isFinite(b)||(i&&a<=x[i-1])))
      throw Error('Expected increasing key times and finite values')
    if (cycle&&y[0]!==y[last]) throw Error('Cycle is open')
    const slope=i=>(y[i+1]-y[i])/(x[i+1]-x[i])
    const tang=(a,b)=>a*b<=0?0:2*a*b/(a+b)
    const m=x.map((_,i)=>i>0&&i<last?tang(slope(i-1),slope(i)):cycle?tang(slope(last-1),slope(0)):0)
    return t=>{
      if(!Number.isFinite(t))throw Error('Invalid time')
      if(cycle)t=x[0]+mod(t-x[0],x[last]-x[0])
      if(t<=x[0])return y[0]
      if(t>=x[last])return y[last]
      let i=0
      while(x[i+1]<t)i++
      const dt=x[i+1]-x[i],u=(t-x[i])/dt
      return mix(y[i],y[i+1],ease(u))+dt*u*(1-u)*((1-u)*m[i]-u*m[i+1])
    }
  }
  function mod(t,period){return ((t%period)+period)%period}
  function compile({id,keys,channels,delays={},cycle=false}){
    if(typeof id!=='string'||!id.trim()||!Array.isArray(keys)||keys.length<2||keys[0].at!==0||!Array.isArray(channels)||!channels.length||channels.some(k=>typeof k!=='string'||!k.trim()))throw Error('Missing clip data')
    const duration=keys.at(-1).at
    if(keys.some(k=>typeof k.name!=='string'||!k.name.trim()||!['pose','breakdown'].includes(k.kind)||!['observed','estimated','authored'].includes(k.evidence)||!Array.isArray(k.values)||k.values.length!==channels.length))throw Error('Check key names, evidence and channels')
    if(new Set(channels).size!==channels.length)throw Error('Duplicate channel')
    for(const [name,lag] of Object.entries(delays))if(!channels.includes(name)||!Number.isFinite(lag))throw Error('Invalid delay')
    if(typeof cycle!=='boolean')throw Error('Expected boolean cycle')
    const endTime=cycle?duration:duration+Math.max(0,...Object.values(delays))
    const tracks=channels.map((name,i)=>{
      const sample=curve(keys.map(k=>[k.at,k.values[i]]),{cycle})
      const lag=Object.hasOwn(delays,name)?delays[name]:0
      return t=>sample(t-lag)
    })
    function at(t){
      return Object.fromEntries(channels.map((name,i)=>[name,tracks[i](t)]))
    }
    return {id,duration,endTime,cycle,keys,at}
  }
  // Sample the final evaluated rig, including skin helpers and facial channels.
  function audit(duration,read,{hz=60}={}){
    if(!(duration>0&&hz>0&&Number.isFinite(duration*hz)))throw Error('Invalid sampling range')
    const steps=Math.ceil(duration*hz)
    let first,last,still=0,freeze=0,peak=0,index=0
    const maxDelta=(a,b)=>a.reduce((d,x,k)=>Math.max(d,Math.abs(x-b[k])),0)
    for(let j=0;j<=steps;j++){
      const row=Array.from(read(j*duration/steps))
      if(!row.length||row.some(x=>!Number.isFinite(x))||(last&&row.length!==last.length))throw Error('Invalid sample '+j)
      if(!j)first=row
      else{
        const d=maxDelta(row,last)
        if(d>peak){peak=d;index=j}
        still=d<1e-7?still+1:0
        freeze=Math.max(freeze,still)
      }
      last=row
    }
    return {loopError:maxDelta(first,last),stillSeconds:freeze*duration/steps,peak,peakTime:index*duration/steps}
  }
  return {clamp,mix,ease,rise,gate,blink,transition,curve,mod,compile,audit}
})()
if(typeof module!=='undefined')module.exports=Motion
