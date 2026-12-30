// No directory walks. The release inputs must also exist in a model-free checkout.
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const read=file=>fs.readFileSync(path.join(root,file),'utf8')
const target=process.argv[2]
if(!target)throw Error('Expected resource directory')
fs.mkdirSync(target,{recursive:true})
const parser=read('node_modules/three/examples/jsm/libs/mmdparser.module.js')
const marker='export { MMDParser, CharsetEncoder, Parser };'
if(!parser.includes(marker))throw Error('Run npm ci with the locked three version')
const scripts=[
 read('node_modules/three/build/three.min.js'),
 'const PmxParser=(()=>{\n'+parser.replace(marker,'return Parser;')+'\n})()',
 ...['motion/engine','motion/player','motion/triggers','rig/standing','rig/expressions','rig/hit-test'].map(k=>read('desktop/'+k+'.js')),
 'const defaultSettings='+JSON.stringify(JSON.parse(read('desktop/runtime/settings.json'))),
 ...['poses','clips','rig','idle','walk','actions','camera','model','controller'].map(k=>read('desktop/runtime/'+k+'.js'))
]
const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<style>body{margin:0;overflow:hidden}canvas{display:block;width:100vw;height:100vh}</style>
<body><div id="stage"></div>`+scripts.map(s=>'<script>'+s.replaceAll('</script>', '<\\/script>')+'\n</script>').join('\n')+'</body></html>'
if(/data:image\/\w+;base64,[a-zA-Z0-9+/]{20}|[A-Za-z0-9+/]{512}|\/Users\/|preview\/|W02/.test(html))throw Error('Unexpected data in renderer')
for(const [file,content] of Object.entries({
 'stage.html':html,
 'settings.json':read('desktop/runtime/settings.json'),
 'ThirdParty.txt':[
   'Dracaene Desktop',read('LICENSE'),
   'three.js',read('node_modules/three/LICENSE'),
   'MMDParser (takahirox)',read('licenses/mmd-parser.txt')
 ].join('\n')
}))fs.writeFileSync(path.join(target,file),content)
