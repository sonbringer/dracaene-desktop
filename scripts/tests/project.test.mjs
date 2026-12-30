import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {execFileSync} from 'node:child_process'
import os from 'node:os'
const root=fileURLToPath(new URL('../../',import.meta.url))
const read=file=>fs.readFileSync(path.join(root,file),'utf8').replaceAll('\r\n','\n')
const json=file=>JSON.parse(read(file))
const files=read('.gitignore').split('\n').filter(s=>s.startsWith('!/')&&!s.endsWith('/')).map(s=>s.slice(2))

test('links, skill routes and launch commands resolve in a clean checkout',()=>{
  for(const file of files){
    assert.ok(fs.statSync(path.join(root,file)).isFile(),file)
    if(!file.endsWith('.md'))continue
    for(const [,url] of read(file).matchAll(/\]\(([^)]+)\)/g)){
      if(/^(https?:|#)/.test(url))continue
      const dest=path.resolve(root,path.dirname(file),url.split('#')[0])
      const rel=path.relative(root,dest)
      assert.ok(files.includes(rel.split(path.sep).join('/')) ||
        (!rel.startsWith('..') && fs.statSync(dest,{throwIfNoEntry:false})?.isDirectory()),file+' -> '+url)
    }
  }
  const skills=files.filter(s=>s.endsWith('/SKILL.md'))
  for(const name of ['pet-design','pet-pose-reference','pet-motion-author','pet-motion-review','pet-release-check','pet-docs-sync']){
    assert.ok(skills.includes('skills/'+name+'/SKILL.md'),name)
  }
  for(const file of skills){
    const name=file.split('/')[1]
    assert.ok(read(file).startsWith('---\nname: '+name+'\ndescription: '))
    assert.ok(read('skills/'+name+'/agents/openai.yaml').includes('$'+name+' '))
    assert.ok(read('AGENTS.md').includes(file))
    assert.ok(read('skills/README.md').includes(name+'/SKILL.md'),name)
    const docs=name==='pet-docs-sync'?['documentation','framework']:name==='pet-release-check'?['release','documentation']:['framework','motion-workflow']
    for(const target of docs){
      assert.ok(read(file).includes('](../../doc/'+target+'.md)'),file+' -> '+target)
    }
    for(const [,ref] of read(file).matchAll(/`((?:doc|scripts|desktop)\/[\w./-]+)`/g)){
      if(!ref.endsWith('/'))assert.ok(files.includes(ref),file+' -> '+ref)
    }
  }
  for(const cmd of Object.values(json('package.json').scripts)){
    for(const file of cmd.split(' ').filter(s=>s.startsWith('scripts/')))assert.ok(files.includes(file),file)
  }
})
test('project glossary pairs one Chinese name with one English name',()=>{
  const zh=new Set(),en=new Set()
  const lines=read('doc/framework.md').split('\n')
  for(let i=0;i<lines.length;i++){
    if(!lines[i].startsWith('| 中文 | English |'))continue
    for(i+=2;i<lines.length && lines[i].startsWith('|');i++){
      const [,cn,english,meaning]=lines[i].split('|').map(v=>v.trim())
      assert.ok(cn && english && meaning,lines[i])
      assert.ok(!zh.has(cn) && !en.has(english.toLowerCase()),lines[i])
      zh.add(cn)
      en.add(english.toLowerCase())
    }
  }
  for(const type of new Set(json('doc/motions.json').motions.map(item=>item.type))){
    assert.ok(en.has(type),type)
  }
})
test('npm, Windows host, lock files and asset fingerprints agree',()=>{
  const pkg=json('package.json'),lock=json('package-lock.json')
  const project=read('desktop/windows/WanzhouPet.csproj')
  assert.equal(pkg.version,lock.packages[''].version)
  assert.deepEqual(pkg.devDependencies,lock.packages[''].devDependencies)
  assert.ok(project.includes('<Version>'+pkg.version+'</Version>'))
  assert.ok(read('desktop/windows/app.manifest').includes('version="'+pkg.version+'.0"'))
  const nuget=json('desktop/windows/packages.lock.json')
  for(const group of Object.values(nuget.dependencies)){
    const version=group['Microsoft.Web.WebView2']?.resolved
    if(version)assert.ok(project.includes('Include="Microsoft.Web.WebView2" Version="'+version+'"'))
  }
  const hashes=f=>read(f).match(/[a-f0-9]{64}/g)?.sort()
  const base=hashes('desktop/mac/Storage.swift')
  assert.equal(base.length,2)
  for(const f of ['desktop/windows/ModelFolder.cs','scripts/review/lab.mjs'])assert.deepEqual(hashes(f),base)
})
test('documented durations and hold points follow the compiled clocks',()=>{
  const Motion=createRequire(import.meta.url)('../../desktop/motion/engine.js')
  const clips=new Function('Motion',read('desktop/runtime/clips.js')+';return clips')(Motion)
  const motions=json('doc/motions.json').motions
  for(const key of ['walk','seat','guard','flower','show']){
    const clip=clips[key],entry=motions.find(m=>m.id===clip.id)
    assert.ok(entry,key)
    assert.ok(Math.abs(clip.duration-entry.durationSeconds)<1e-8,key)
    if(clip.hold)clip.hold.forEach((t,i)=>assert.ok(Math.abs(t-entry.holdSeconds[i])<1e-8))
  }
  assert.equal(motions.find(m=>m.id==='W01').stepSeconds,clips.walk.step)
})
test('runtime bundle contains the three declared resources and license notices',()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pet-test-'))
  try{
    execFileSync(process.execPath,['scripts/bundle.mjs',tmp],{cwd:root})
    assert.deepEqual(fs.readdirSync(tmp).sort(),['ThirdParty.txt','settings.json','stage.html'])
    const notices=fs.readFileSync(path.join(tmp,'ThirdParty.txt'),'utf8').replaceAll('\r\n','\n')
    for(const f of ['LICENSE','licenses/three.txt','licenses/mmd-parser.txt'])assert.ok(notices.includes(read(f).trim()))
  }finally{fs.rmSync(tmp,{recursive:true,force:true})}
})
test('Windows production file list can build the same runtime without test sources',()=>{
  const script=read('scripts/windows/package.ps1')
  const list=script.match(/\$SourceFiles = @\(([\s\S]*?)\n\)/)[1]
  const inputs=Array.from(list.matchAll(/"([^"]+)"/g),m=>m[1])
  assert.equal(new Set(inputs).size,inputs.length)
  const project=read('desktop/windows/WanzhouPet.csproj')
  const excluded=project.match(/<Compile Remove="([^"]+)"/)[1].split(';')
  for(const file of files.filter(f=>f.startsWith('desktop/windows/'))){
    assert.equal(inputs.includes(file),!excluded.includes(path.basename(file)),file)
  }
  for(const f of ['scripts/windows/test.ps1','scripts/windows/build.ps1']){
    assert.ok(read(f).includes('scripts\\bundle.mjs') && read(f).includes('desktop\\windows\\WanzhouPet.csproj'))
  }
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'pet-package-'))
  try{
    for(const file of inputs){
      assert.ok(files.includes(file),file)
      const target=path.join(temp,file)
      fs.mkdirSync(path.dirname(target),{recursive:true})
      fs.copyFileSync(path.join(root,file),target)
    }
    for(const file of ['LICENSE','build/three.min.js','examples/jsm/libs/mmdparser.module.js']){
      const dest=path.join(temp,'node_modules/three',file)
      fs.mkdirSync(path.dirname(dest),{recursive:true})
      fs.copyFileSync(path.join(root,'node_modules/three',file),dest)
    }
    const run=(cwd,out)=>execFileSync(process.execPath,['scripts/bundle.mjs',path.join(temp,out)],{cwd})
    run(root,'normal')
    run(temp,'production')
    for(const name of ['stage.html','settings.json','ThirdParty.txt']){
      assert.ok(fs.readFileSync(path.join(temp,'normal',name)).equals(fs.readFileSync(path.join(temp,'production',name))))
    }
  }finally{fs.rmSync(temp,{recursive:true,force:true})}
})
