import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
const dir=path.join(process.argv[2],'Contents')
const allowed=['Info.plist','MacOS/Wanzhou','Resources/Pet.icns','Resources/ThirdParty.txt',
  'Resources/settings.json','Resources/stage.html','_CodeSignature/CodeResources']
const files=fs.readdirSync(dir,{recursive:true}).filter(k=>{
  const stat=fs.lstatSync(path.join(dir,k))
  assert(!stat.isSymbolicLink(),k)
  return !stat.isDirectory()
})
assert.deepEqual(files.sort(),allowed.sort())
const html=fs.readFileSync(path.join(dir,'Resources/stage.html'),'utf8')
assert(html.length<1500000)
assert(!/data:image\/\w+;base64,[a-zA-Z0-9+/]{20}|[a-zA-Z0-9+/]{512}|models?\/|assets\/|\/Users\/|preview\/|W02|shieldData|\.mp4/i.test(html))
assert(html.includes('startPet(') && html.includes('new PmxParser('))
execFileSync('codesign',['--verify','--strict',process.argv[2]])
console.log('PASS 应用清单与签名检查，共 '+files.length+' 个文件。')
