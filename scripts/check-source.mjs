// Check the index, including files added with --force. No network access.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const git=(...args)=>execFileSync('git',args,{maxBuffer:1024*1024*4})
const icons=new Map([
  ['desktop/windows/Assets/Pet.ico','3d35e31c5f472ea96370fc0fa7d1d9297a2e3df7edf0c382e5f83db8157d2c5a'],
  ['desktop/windows/Assets/TrayOnDark.ico','cd9dc80c14ab15b8e129a73a19acaebbca68b509b8e399d7482b7248dc8cf115'],
  ['desktop/windows/Assets/TrayOnLight.ico','de25af13e68a501bb050eec0ffc0fad0fb6b629ad9ff047582539353adfdb9cc']
])
const rows=git('ls-files','--stage','-z').toString().split('\0').filter(Boolean).map(row=>{
  const [mode,hash,stage]=row.slice(0,row.indexOf('\t')).split(' ')
  return {mode,hash,stage,file:row.slice(row.indexOf('\t')+1)}
})
const index=new Map(rows.map(row=>[row.file,row]))
const fail=(file,reason)=>{throw Error(JSON.stringify(file)+' '+reason)}
const load=file=>{
  const item=index.get(file)
  if(!item || !/^(100644|100755)$/.test(item.mode) || item.stage!=='0')fail(file,'缺失、冲突或非常规文件')
  if(Number(git('cat-file','-s',item.hash))>512*1024)fail(file,'超过单个源码文件大小上限')
  return git('cat-file','blob',item.hash)
}
const rules=load('.gitignore').toString().split(/\r?\n/).filter(l=>l&&!l.startsWith('#'))
if(rules.shift()!=='*')fail('.gitignore','必须默认排除新文件')
const allowed=new Set()
for(const rule of rules){
  if(!/^!\/[\p{L}\p{N}._/-]+$/u.test(rule)||rule.includes('..'))fail('.gitignore','只允许明确路径')
  if(!rule.endsWith('/'))allowed.add(rule.slice(2))
}
for(const required of ['LICENSE','README.md','.github/CODEOWNERS','.github/workflows/ci.yml','scripts/check-source.mjs','scripts/docs.mjs','doc/i18n.json',
  'README_EN.md','doc/en/framework.md','licenses/three.txt',
  'licenses/mmd-parser.txt','package-lock.json','desktop/windows/packages.lock.json',...icons.keys()]){
  if(!allowed.has(required))fail(required,'缺少必备条目')
}
for(const file of allowed)if(!index.has(file))fail(file,'文件尚未加入索引或规则已过期')
const rootFiles=/^(LICENSE|\.gitignore|\.gitattributes|\.editorconfig|小挽昼预览\.command|package(-lock)?\.json|[A-Z_]+\.md)$/
const sourceDirs=/^(desktop|scripts|skills|doc|licenses|\.github\/workflows)\/.+\.(md|js|mjs|cjs|c|swift|cs|csproj|manifest|yml|yaml|json|sh|ps1|py|txt)$/
const risks=[
  ['私密凭据',/-----BEGIN [A-Z0-9 ]*(?:PRIVATE KEY|CERTIFICATE)-----|(?:gh[pousr]_|github_pat_|sk-proj-)[a-zA-Z0-9_-]{20,}|AKIA[A-Z0-9]{16}/],
  ['本机路径',/(?:\/Users\/|\/home\/|[A-Za-z]:\\+Users\\+)[\w.-]+[\\/]/i],
  ['内嵌资源',/data:[\w.+/-]+;base64,[A-Za-z0-9+/]{20}|[A-Za-z0-9+/]{512}|(?:["'](?:positions|vertices|skinWeights|uvs|indices)["']\s*:\s*\[[\s\d.,[\]e-]{400})/i],
  ['凭据 URL',/https?:\/\/[^\s/@:]+:[^\s/@]+@/i]
]
for(const {file} of rows){
  if(/(^|\/)(?:\.env(?:\.|$)|\.ssh\/|\.aws\/|\.build\/|\.local\/|\.agents\/|preview\/|node_modules\/|dist\/|[\w.-]*(?:credentials?|secret|token|private[-_]?key|id_rsa)\.)/i.test(file))
    fail(file,'私有或生成的路径')
  if(!allowed.has(file))fail(file,'未列入公开清单')
  const raw=load(file)
  if(icons.has(file)){
    if(createHash('sha256').update(raw).digest('hex')!==icons.get(file))fail(file,'图标发生变化，需重新核对')
    continue
  }
  const githubFile=file==='.github/CODEOWNERS'||file==='.github/pull_request_template.md'
  if(!githubFile&&!rootFiles.test(file)&&!sourceDirs.test(file))fail(file,'不允许的源码类型')
  if(raw.includes(0))fail(file,'二进制内容')
  const source=new TextDecoder('utf-8',{fatal:true}).decode(raw)
  for(const [label,rx] of risks)if(rx.test(source))fail(file,label)
}
console.log('PASS 索引中 '+rows.length+' 个文件与公开清单一致，含 '+icons.size+' 个已核对的图标。')
