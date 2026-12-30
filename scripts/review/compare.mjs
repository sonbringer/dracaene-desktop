// Use two local files, line up a known event, retain real time and drop audio.
import fs from 'node:fs'
import path from 'node:path'
import {spawnSync,execFileSync} from 'node:child_process'
const [reference,tRef,take,tTake,lead='0',seconds='5',...rest]=process.argv.slice(2)
const nums=[tRef,tTake,lead,seconds].map(Number)
const [a,b,pre,duration]=nums
if(rest.length || nums.some(x=>!Number.isFinite(x)||x<0) || pre>Math.min(a,b) || duration<=pre ||
   ![reference,take].every(f=>f && fs.statSync(f,{throwIfNoEntry:false})?.isFile()))
  throw Error('npm run compare -- 参考视频 事件秒数 候选视频 事件秒数 [提前秒数] [总时长]')
const out='.build/review/checks'
fs.mkdirSync(out,{recursive:true})
const dest=path.join(out,'compare-'+Date.now()+'.mp4')
const args=['-hide_banner','-loglevel','error','-nostdin','-n']
for(const [f,t] of [[reference,a],[take,b]])args.push('-protocol_whitelist','file','-ss',String(t-pre),'-i',path.resolve(f))
const normalize='setpts=PTS-STARTPTS,fps=60,scale=-2:720,setsar=1'
const filter='[0:v]'+normalize+'[a];[1:v]'+normalize+'[b];[a][b]hstack=inputs=2:shortest=1[v]'
const r=spawnSync('ffmpeg',[...args,'-filter_complex',filter,'-map','[v]','-an','-map_metadata','-1',
  '-t',String(duration),'-pix_fmt','yuv420p','-c:v','libx264','-crf','16','-movflags','+faststart',dest],{stdio:'inherit'})
if(r.error)throw r.error
if(r.status!==0)throw Error('视频对齐失败')
const streams=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_type,duration','-of','json',dest],{encoding:'utf8'})).streams
if(streams.length!==1 || streams[0].codec_type!=='video' || !(Number(streams[0].duration)>pre))
  throw Error('输出未覆盖对齐事件，请核对素材和时间码')
console.log(dest)
