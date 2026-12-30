// All clip times are in seconds. The two retimed actions map their clock
// back to the contact keys so the middle can loop or stretch independently.
const clips=(()=>{
 const key=(at,name,values,kind='breakdown',evidence='estimated')=>({at,name,values,kind,evidence})
 const pose=(at,name,values,evidence='estimated')=>key(at,name,values,'pose',evidence)
 const build=(id,name,channels,keys,options={})=>({name,...Motion.compile({id,channels,keys,...options})})
 const sitting=[1,1,1,0,0,0,0,1]
 const home=[0,0,0,0,0,0,0,0]
 const seatKeys=build('S04','抛盾坐下',['free','bend','fold','lift','bow','turn','spread','lap'],[
  pose(0,'自然待机',home,'observed'),
  key(.31,'侧看花盾',[0,0,0,0,0,0,0,0]),
  key(.72,'握住盾沿',home),
  key(.92,'提盾蓄力',[.11,.02,0,0,6,12,.04,0]),
  key(1.13,'松腕掷出',[.62,.05,0,0,11,19,.16,0]),
  key(1.41,'盾沿先触地',[1,.082,0,0,15,13,.2,0]),
  key(1.55,'另一侧拍下',[1,.11,0,0,17,11,.22,0]),
  key(1.73,'屈膝借力',[1,.22,0,0,21,6,.29,0]),
  key(1.895,'蹬地后跃',[1,.056,.025,1.06,5,0,.81,0]),
  key(2.09,'双腿收起',[1,.12,.63,2.84,-5,-4,.97,.01]),
  key(2.30,'越过盾沿',[1,.50,.944,1.07,6,-1,.63,.18]),
  key(2.505,'双膝落稳',[1,1,1,0,17,2,.16,.69]),
  key(2.74,'双手落膝',[1,1,1,0,6,3,0,.98]),
  pose(3.04,'坐稳',sitting,'observed'),
  pose(7.04,'坐姿待机',sitting,'observed'),
  key(7.33,'俯身借力',[1,.986,1,0,18,-3,.13,.82]),
  key(7.56,'抬髋',[1,.66,.96,.64,20,-4,.46,.19]),
  key(7.86,'向前跃下',[1,.143,.65,2.82,3,-6,.98,0]),
  key(8.12,'双脚伸展',[1,.04,.08,1.22,-3,2,.78,0]),
  key(8.295,'落地缓冲',[1,.142,0,0,14,8,.48,0]),
  key(8.55,'回身接盾',[1,.09,0,0,10,15,.19,0]),
  key(8.94,'扶稳盾沿',[.35,.02,0,0,2,6,.04,0]),
  key(9.265,'松手收盾',home),
  pose(10,'自然待机',home,'observed')
 ])
 seatKeys.hold=[3.04,7.04]
 const cupKeys=build('D01b','花朵托腮',['upR','upL','cupR','cupL','incline','tilt','smile'],[
   pose(0,'自然站立',[0,0,0,0,0,0,0]),
   key(.105,'抬眼预备',[.065,0,0,0,-.16,-.05,.03]),
   key(.24,'右手先起',[.68,.16,.12,0,.22,0,.08],'breakdown','observed'),
   key(.385,'左手跟上',[1,.76,.72,.24,.81,.36,.43]),
   key(.49,'右拳贴近',[1,1,1,.76,1.08,.8,.76]),
   pose(.625,'双手成花',[1,1,1,1,1,1,1],'observed'),
   key(.79,'头轻落',[1,1,1,1,.91,1.08,.98]),
   key(1.42,'托住',[1,1,1,1,.98,.92,.93]),
   pose(1.83,'回看',[1,1,1,1,1,1,1],'observed'),
   key(1.99,'先松左腕',[1,.96,.96,.47,.88,.75,.84]),
   key(2.14,'右手离开',[.87,.53,.36,.05,.5,.26,.66]),
   key(2.34,'手臂放下',[.29,.04,0,0,-.06,-.04,.25]),
   pose(2.58,'回正',[0,0,0,0,0,0,0])
 ])
 // Preserve the tested airborne and contact keys, shorten the formerly posed ends.
 const seatAt=t=>t<1.13 ? t-.33*Motion.rise(t,0,1.13) : t>8.94 ? t-.33-.37*Motion.rise(t,8.94,10) : t-.33
 const seat=build('S04','抛盾坐下',['free','bend','fold','lift','bow','turn','spread','lap'],
  seatKeys.keys.map((k,i)=>({...k,at:seatAt(k.at),name:({1:'侧身伸手',2:'接盾起势',3:'顺势提盾',21:'顺势收盾',22:'放松手臂'})[i]||k.name})))
 seat.hold=seatKeys.hold.map(seatAt)
 seat.source=t=>{
   if(t<=0)return 0
   if(t>=seat.duration)return 10
   if(t>=.8&&t<=8.61)return t+.33
   let lo=t,hi=t+.701
   for(let n=0;n<28;n++){const mid=(lo+hi)*.5;if(seatAt(mid)<t)lo=mid;else hi=mid}
   return Motion.clamp((lo+hi)*.5,0,10)
 }
 const guard=build('G01','落盾藏身',['step','turn','lift','squat','brace','bow'],[
   pose(0,'自然待机',[0,0,0,0,0,0],'observed'),
   key(.14,'压低重心',[.18,.025,0,.024,0,.05]),
   key(.33,'伸手接盾',[.65,.21,.48,.085,.15,.15]),
   key(.57,'提盾绕向身前',[.98,.651,1,.255,.57,.355]),
   key(.76,'护住身前',[1,.936,.8,.67,.897,.705]),
   pose(.94,'盾沿触地',[1,1,0,.972,1,.955]),
   key(1.035,'卸力',[1,1,.031,1.013,1,1.036]),
   key(1.18,'藏稳',[1,1,0,1,1,1]),
   pose(2.12,'盾后呼吸',[1,1,0,1,1,1]),
   key(2.31,'抬头借力',[1,1,.072,.967,1,.895]),
   key(2.535,'提起花盾',[1,.892,.942,.625,.8,.695]),
   key(2.78,'向侧面送出',[.895,.47,.785,.191,.36,.268]),
   key(3.05,'放下双手',[.43,.088,.231,.073,.032,.112]),
   key(3.26,'松肩',[.114,0,0,.018,0,.025]),
   pose(3.6,'自然待机',[0,0,0,0,0,0],'observed')
 ])
 const show=build('G02','持盾微笑',['body','hand','wave','toe','smile'],[
   pose(0,'自然待机',[0,0,0,0,0],'observed'),
   key(.21,'移重',[.105,.076,.008,.09,0]),
   key(.49,'花盾立起',[.48,.62,.26,.46,0]),
   key(.78,'抬手侧身',[.92,.97,.805,.933,0]),
  pose(1.08,'站稳 · 平静',[1,1,1,1,0],'authored'),
  key(1.38,'开始微笑',[1,1,1,1,0],'breakdown','authored'),
  key(1.69,'嘴角上扬',[1,1,1,1,.58],'breakdown','authored'),
  pose(2.05,'微笑 · T04',[1,1,1,1,1],'observed'),
  key(3.13,'准备收盾',[1,1,1,1,1]),
   key(3.54,'放下右手',[.83,.92,.56,.84,1]),
   key(3.9,'收回脚尖',[.34,.32,.083,.31,1]),
   pose(4.42,'自然待机',[0,0,0,0,1],'observed')
 ])
 // Only stretch the time spent supporting the chin. Both ends play at full speed.
 const stretch=t=>t+.48*Motion.rise(t,.795,1.83)
 const flower=build('D01b','花朵托腮',['upR','upL','cupR','cupL','incline','tilt','smile'],cupKeys.keys.map(k=>({...k,at:stretch(k.at)})))
 flower.keepStance=true
 flower.source=t=>{
    if(t<=.795)return t
    if(t>=2.31)return t-.48
    let lo=.795,hi=1.83
    for(let n=0;n<26;n++){let m=(lo+hi)/2;if(stretch(m)<t)lo=m;else hi=m}
    return .5*(lo+hi)
 }
 return {seat,guard,show,flower,seatKeys,cupKeys}
})()
clips.walk=(()=>{
 const key=(frame,name,values,kind='breakdown',evidence='estimated')=>({frame,name,values,kind,evidence})
 const points=[
  // Frame in a 64-frame stride, boot pitch, floor gap, lateral ankle
  // correction in flight, pelvis, lift, hip turn, wrist opening.
  key(0,'前脚跟接地',[-13,0,0,.06,-.097,1,.30],'pose','observed'),
  key(2.5,'前掌落下',[-3,0,0,.28,-.164,.96,.17]),
  key(5,'后脚跟抬起',[0,0,0,.57,-.142,.85,.02],'breakdown','observed'),
  key(8,'后脚尖松开',[0,0,0,.84,-.033,.64,.05]),
  key(11.5,'鞋底翻出',[0,0,0,1,.091,.39,.29],'pose','observed'),
  key(15.5,'收膝带脚',[0,0,0,.96,.168,.13,.70]),
  key(19,'两靴擦过',[0,0,0,.80,.191,-.21,.94],'pose','observed'),
  key(23,'小腿前送',[.25,0,0,.62,.15,-.58,1]),
  key(27.5,'前脚将落',[2.2,0,0,.29,.043,-.87,.81]),
  key(30,'脚尖轻抬',[6.6,0,0,.11,-.035,-.97,.54],'breakdown','observed'),
  key(32,'换脚',[12,0,0,-.06,-.097,-1,.30],'pose','observed'),
  key(34.5,'留下后脚尖',[21,0,0,-.28,-.164,-.96,.17]),
  key(37,'提跟承重',[35,0,0,-.57,-.142,-.85,.02]),
  key(40,'前掌离地',[51,0,0,-.84,-.033,-.64,.05]),
  key(43.5,'脚跟收向身后',[63,.294,.27,-1,.091,-.39,.29],'pose','observed'),
  key(47.5,'脚尖追上',[44,.204,.52,-.96,.168,-.13,.70]),
  key(51,'贴地经过',[14,.044,.62,-.80,.191,.21,.94],'pose','observed'),
  key(55,'贴地前送',[1,.056,.45,-.62,.15,.58,1]),
  key(59.5,'伸膝',[-2.6,.115,.13,-.29,.043,.87,.81]),
  key(62,'露出前掌',[-9,.079,.022,-.11,-.035,.97,.54]),
  key(64,'下一步',[-13,0,0,.06,-.097,1,.30],'pose','observed')
 ]
 const channels=['pitch','gap','out','lean','lift','twist','open']
 const build=(step,cycles)=>{
   const period=step*2,frames=step*60
   const track=Motion.compile({id:'W01',channels,cycle:true,keys:points.map(({frame,...k})=>({...k,at:frame/64*period}))})
   return {...track,name:'散步',duration:period*cycles,endTime:period*cycles,period,step,frames,phase:t=>t/period}
 }
 return build(32/60,4)
})()
