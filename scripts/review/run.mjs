import fs from 'node:fs'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

process.chdir(fileURLToPath(new URL('../../',import.meta.url)))
const [mode='audit', ...ids]=process.argv.slice(2)
const jobs = {audit:['audit','measure','faces','contact'], bridge:['windows-bridge'], contact:['contact'], angles:['angles'], record:['record']}
if(!Object.hasOwn(jobs,mode) || (mode!=='record' && ids.length))
  throw Error('npm run review -- [audit | bridge | contact | angles | record [ID ...]]')
if(!fs.existsSync(process.env.PET_MODEL_DIR || 'assets/德蕾琪娜'))
  throw Error('请将 PET_MODEL_DIR 指向本机原版人物目录')
function run(...args) {
  const result=spawnSync(process.execPath,args,{stdio:'inherit'})
  if(result.error)throw result.error
  if(result.status!==0)process.exit(result.status??1)
}
fs.mkdirSync('.build/review/checks',{recursive:true})
run('scripts/bundle.mjs','.build/review/after')
for(const job of jobs[mode])run('scripts/review/'+job+'.mjs',...ids)
