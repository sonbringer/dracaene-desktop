import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'

const root=fileURLToPath(new URL('../../',import.meta.url))
const record='doc/i18n.json'
const files=fs.readFileSync(path.join(root,'.gitignore'),'utf8')
  .split(/\r?\n/).filter(s=>s.startsWith('!/')&&!s.endsWith('/')).map(s=>s.slice(2))

// The same CLI must work in a source archive with no .git, node_modules or network.
function fixture(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pet docs 中文 '))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const file=name=>path.join(dir,name)
  for (const name of files) {
    fs.mkdirSync(path.dirname(file(name)),{recursive:true})
    fs.copyFileSync(path.join(root,name),file(name))
  }
  const read=name=>fs.readFileSync(file(name),'utf8')
  const write=(name,value)=>fs.writeFileSync(file(name),value)
  function edit(name,from,to) {
    const text=read(name)
    assert.ok(text.includes(from),name+' missing fixture token '+from)
    write(name,text.replace(from,to))
  }
  function run(ok,...args) {
    const result=spawnSync(process.execPath,['scripts/docs.mjs',...args],{cwd:dir,encoding:'utf8'})
    const message=result.stdout+result.stderr
    assert.ifError(result.error)
    assert.equal(result.status,ok ? 0 : 1,message)
    return message
  }
  return {dir,file,read,write,edit,pass:(...args)=>run(true,...args),fail:(...args)=>run(false,...args)}
}

test('Chinese edit → stale pair → reviewed English → confirmation. Checks are read-only',t=>{
  const {read,write,pass,fail,file}=fixture(t)
  const zh='README.md', en='README_EN.md'
  const initial=read(record)
  const before=files.map(f=>fs.statSync(file(f)).mtimeMs)
  pass('status')
  pass('check')
  assert.deepEqual(files.map(f=>fs.statSync(file(f)).mtimeMs),before)
  write(zh,read(zh)+'\n请先阅读说明。\n')
  assert.match(pass('status'),/ZH README\.md -> README_EN\.md/)
  assert.match(fail('check'),/ZH README\.md/)
  assert.match(fail('sync',zh),/--unchanged/)
  fail('sync',en)
  fail('sync')
  fail('sync','--all')
  fail('sync',zh,'--unchanged',' ')
  write(en,read(en)+'\n')
  fail('sync',zh)
  assert.equal(read(record),initial)
  write(en,read(en)+'Read the guide first.\n')
  assert.match(pass('status'),/BOTH README\.md/)
  pass('sync',zh)
  pass('check')
  const confirmed=read(record)
  assert.notEqual(confirmed,initial)
  assert.match(pass('sync',zh),/Already confirmed/)
  assert.equal(read(record),confirmed)
})

test('English copyedits, CRLF and documented exceptions are scoped to a single change',t=>{
  const {read,write,pass,fail}=fixture(t)
  for (const file of ['README.md','README_EN.md','AGENTS.md','skills/pet-design/agents/openai.yaml',record]) {
    write(file,read(file).replace(/\r?\n/g,'\r\n'))
  }
  pass('check')
  write('README_EN.md',read('README_EN.md')+'\nA copyedit.\n')
  write('SECURITY.md',read('SECURITY.md')+'\n')
  assert.match(pass('status'),/EN README\.md/)
  pass('sync','README_EN.md')
  assert.match(fail('check'),/ZH SECURITY\.md/)
  pass('sync','SECURITY.md','--unchanged','Chinese spacing only')
  assert.equal(JSON.parse(read(record)).entries['SECURITY.md'].reason,'Chinese spacing only')
  pass('check')
})

test('new pages require a reviewed path, a translation, reciprocal links and explicit retirement',t=>{
  const {read,write,pass,fail,file,edit}=fixture(t)
  const allow=read('.gitignore')
  write('doc/sample.md','# 例子\n\n简体中文 · [English](en/sample.md)\n\n说明。\n')
  assert.match(fail('check'),/allowlist/)
  write('.gitignore',allow+'!/doc/sample.md\n')
  assert.match(fail('check'),/missing translation doc\/en\/sample/)
  write('.gitignore',read('.gitignore')+'!/doc/en/sample.md\n')
  write('doc/en/sample.md','# Example\n\n[简体中文](../framework.md) · English\n\nGuide.\n')
  assert.match(fail('sync','doc/sample.md'),/language link/)
  edit('doc/en/sample.md','framework.md','sample.md')
  pass('sync','doc/sample.md')
  pass('check')
  fail('sync','doc/sample.md','--remove')
  fs.unlinkSync(file('doc/sample.md'))
  write('.gitignore',allow+'!/doc/en/sample.md\n')
  assert.match(fail('check'),/orphan translation/)
  fs.unlinkSync(file('doc/en/sample.md'))
  write('.gitignore',allow)
  assert.match(fail('check'),/REMOVED doc\/sample.md/)
  fail('sync','doc/sample.md')
  pass('sync','doc/sample.md','--remove')
  pass('check')
})

test('invariants cannot be bypassed by confirming a pair',t=>{
  const {edit,write,read,fail}=fixture(t)
  const index=read(record)
  for (const [name,from,to,pattern] of [
    ['doc/en/motion-workflow.md','#incomplete-references','#missing-anchor',/unknown anchor/],
    ['doc/en/motion-workflow.md','#incomplete-references','#set-up-a-comparison',/link targets/],
    ['README_EN.md','doc/en/windows.md','doc/windows.md',/link targets/],
    ['README_EN.md','doc/en/windows.md','doc/en/missing.md',/missing link/],
    ['doc/en/framework.md','| 动作 | Motion |','| 动作 | Animation |',/glossary/],
    ['doc/en/framework.md','D01b','D09b',/IDs or numbers/],
    ['README_EN.md','npm ci --ignore-scripts','npm install',/code block/],
    ['doc/en/motion-workflow.md','G02@R5','G02@R6',/IDs or numbers/],
    ['doc/en/motion-workflow.md','0.075','0.75',/IDs or numbers/],
    ['doc/en/motion-workflow.md','npm run review -- contact','npm run review -- wrong',/inline code/],
    ['skills/README_EN.md','M --> N','M --> G',/diagram/],
    ['skills/pet-design/SKILL_EN.md','# Analyze','---\nname: duplicate\n---\n# Analyze',/registration/],
    ['skills/pet-design/agents/openai.yaml','$pet-design','$pet-other',/invocation/],
    ['AGENTS.md','<!-- English -->','',/English section/],
    ['.github/pull_request_template.md',' / Verification','',/both languages/]
  ]) {
    const original=read(name)
    edit(name,from,to)
    assert.match(fail('sync',name),pattern,name+' '+from)
    assert.equal(read(record),index)
    write(name,original)
  }
})

test('shared data checks every text field, including partial reuse and newly introduced prose',t=>{
  const {read,write,pass,fail}=fixture(t)
  const name='doc/motions.json', original=read(name)
  const data=JSON.parse(original)
  const ref=data.motions.find(m=>m.id==='G02').uses.find(x=>x.id==='T04')
  const key=name+'#motions.G02.uses.T04.detail'
  const save=()=>write(name,JSON.stringify(data))
  const en=ref.detailEn
  delete ref.detailEn
  save()
  assert.ok(fail('check').includes(key))
  ref.detailEn=en
  ref.detail+='。'
  data.motions[0].name+='。'
  save()
  assert.ok(pass('status').includes('ZH '+key))
  fail('sync',name,'--unchanged','Two different changes')
  pass('sync',key,'--unchanged','Added Chinese period')
  assert.match(fail('check'),/T02.name/)
  data.motions[0].nameEn+='.'
  save()
  pass('sync',name)
  pass('check')
  data.note='新的说明'
  save()
  assert.match(fail('check'),/motions.json#note/)
  const character=JSON.parse(read('doc/character.json'))
  delete character.features[0].descriptionEn
  write('doc/character.json',JSON.stringify(character))
  assert.match(fail('check'),/features.maternal.description/)
})

test('translated comments are allowed, executable snippets stay identical',t=>{
  const {edit,pass,fail}=fixture(t)
  const file='doc/en/motion-workflow.md'
  edit(file,'// Wrap to 1.25 seconds','// Return to the start of the hold plus 0.25 s')
  pass('sync',file)
  pass('check')
  edit(file,'player.advance(5.25)','player.advance(5.5)')
  assert.match(fail('sync',file),/code block/)
})

test('both READMEs lead to build, reuse, review, rollback and contribution routes',()=>{
  const read=f=>fs.readFileSync(path.join(root,f),'utf8')
  for (const en of [false,true]) {
    const suffix=en?'_EN.md':'.md', doc=en?'doc/en/':'doc/'
    const visited=new Set(), queue=['README'+suffix]
    while (queue.length) {
      const file=queue.pop()
      if (visited.has(file)) continue
      visited.add(file)
      for (const [,label,href] of read(file).matchAll(/\[([^\]\n]+)\]\(([^)#\n]+)/g)) {
        if (['English','简体中文'].includes(label) || href.startsWith('https:')) continue
        const to=path.posix.join(path.posix.dirname(file),href)
        if (to.endsWith('.md')) queue.push(to)
        else visited.add(to)
      }
    }
    for (const page of ['desktop','windows','motion-workflow','framework','art-direction','modeling','review-template','documentation','release']) {
      assert.ok(visited.has(doc+page+'.md'),page)
    }
    for (const f of ['CONTRIBUTING'+suffix,'doc/motions.json','doc/character.json','scripts/motion/catalog.cjs','skills/README'+suffix]) {
      assert.ok(visited.has(f),f)
    }
    for (const f of files.filter(x=>x.endsWith('/SKILL.md'))) {
      const translated=f.replace(/\.md$/,suffix)
      assert.ok(visited.has(translated),translated)
      assert.ok(read('AGENTS.md').includes(translated),translated)
    }
  }
})
