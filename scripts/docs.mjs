// Offline, index-independent checks for source archives and development copies.
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {checkMarkdown, literals} from './docs-markdown.mjs'

const record = 'doc/i18n.json'
const shared = ['AGENTS.md','.github/pull_request_template.md']
const digest = value => createHash('sha256').update(value).digest('hex')
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b)
// The full digests flag formatting edits. The extra comparison keeps a
// whitespace-only English touch from acknowledging new source meaning.
const words = text => digest(text.trim().replace(/\s+/gu,' '))
const fileOf = key => key.split('#')[0]
const english = file => file.startsWith('doc/') ? 'doc/en/'+file.slice(4) : file.replace(/\.md$/, '_EN.md')
const byName = ([a],[b]) => a < b ? -1 : a > b ? 1 : 0
const han = /\p{Script=Han}/u

function inventory(root, read, fail) {
  const files = new Set()
  for (const rule of read('.gitignore').split('\n')) {
    if (!rule.startsWith('!/') || rule.endsWith('/')) continue
    if (!/^!\/[\p{L}\p{N}._/-]+$/u.test(rule) || rule.includes('..')) throw Error('Invalid allowlist path')
    files.add(rule.slice(2))
  }
  const candidates = new Set([...files].filter(f=>f.endsWith('.md')))
  // Notice even new pages the contributor has forgotten to allowlist.
  function scan(dir) {
    for (const entry of fs.readdirSync(path.join(root,dir),{withFileTypes:true})) {
      const file = dir ? dir+'/'+entry.name : entry.name
      if (entry.isDirectory() && (dir || ['doc','skills','.github'].includes(file))) scan(file)
      if (entry.isFile() && file.endsWith('.md')) candidates.add(file)
    }
  }
  scan('')
  for (const name of [...shared,...candidates,record]) {
    if (!files.has(name)) fail(name,'missing from .gitignore allowlist')
  }
  for (const file of files) {
    const st = fs.lstatSync(path.join(root,file),{throwIfNoEntry:false})
    if (!st?.isFile()) throw Error(file+' missing or not a regular file')
  }
  const pairs = []
  const expected = new Set()
  for (const file of candidates) {
    if (file.startsWith('doc/en/') || file.endsWith('_EN.md')) continue
    const en = shared.includes(file) ? file : english(file)
    pairs.push([file,en])
    expected.add(en)
    if (!files.has(en)) fail(file,'missing translation '+en)
  }
  for (const file of candidates) {
    if (!pairs.some(([zh])=>zh===file) && !expected.has(file)) fail(file,'orphan translation')
  }
  return {files,pairs}
}

function splitText(file, text, add) {
  const split = (line, separator, key) => {
    const sides = line.split(separator)
    if (sides.length!==2) throw Error(file+' needs both languages at '+key)
    add(file+'#'+key, ...sides)
  }
  if (file==='AGENTS.md') {
    const parts=text.split('<!-- English -->')
    if (parts.length!==2) throw Error(file+' needs one English section')
    add(file, ...parts)
  } else if (file.endsWith('.yaml')) {
    const lines=text.trimEnd().split('\n')
    if (lines.shift()!=='interface:' || lines.length!==3) throw Error(file+' invalid skill interface')
    for (const key of ['display_name','short_description','default_prompt']) {
      const value=JSON.parse(lines.find(line=>line.startsWith('  '+key+': '))?.slice(key.length+4) || 'null')
      if (typeof value!=='string') throw Error(file+' missing '+key)
      if (key==='default_prompt' && !value.startsWith('$'+file.split('/')[1]+' ')) throw Error(file+' invalid skill invocation')
      split(value,' | ',key)
    }
  } else {
    let i=0
    for (const line of text.split('\n').filter(x=>x.trim())) split(line,' / ','row'+(++i))
    if (!i) throw Error(file+' missing template')
  }
}

function structured(file, data, add, fail) {
  const required = file==='doc/motions.json' ? ['game','character','pitchConvention'] : ['game','character','perspective']
  function visit(value, prefix) {
    if (Array.isArray(value)) {
      for (const [index, item] of value.entries()) visit(item, prefix+'.'+(item?.id ?? index))
    } else if (value && typeof value==='object') {
      const fields = !prefix ? required : prefix.includes('.uses.') ? ['detail']
        : /^motions\.[^.]+$/.test(prefix) ? ['name','inspiration']
        : /^(features|behaviors)\.[^.]+$/.test(prefix) ? ['name','description'] : []
      for (const field of fields) {
        if (typeof value[field]!=='string' || !value[field].trim()) fail(file, 'missing source '+prefix+'.'+field)
      }
      for (const [name,v] of Object.entries(value)) {
        const key = prefix ? prefix+'.'+name : name
        if (name.endsWith('En')) {
          if (typeof value[name.slice(0,-2)]!=='string' || !han.test(value[name.slice(0,-2)])) {
            fail(file, 'unexpected translation '+key)
          }
        } else if (typeof v==='string' && han.test(v)) {
          add(file+'#'+key, v, value[name+'En'])
        } else visit(v,key)
      }
    } else if (typeof value==='string' && han.test(value)) {
      fail(file,'text needs a named bilingual field at '+prefix)
    }
  }
  visit(data,'')
}

function collect(root,read,fail) {
  const {files,pairs}=inventory(root,read,fail)
  const units=new Map(), aliases=new Map()
  function add(key,zh,en) {
    if (!zh?.trim() || !han.test(zh) || typeof en!=='string' || !/[a-z]{2}/i.test(en) || zh.trim()===en.trim()) {
      fail(key,'missing bilingual text')
      return
    }
    if (units.has(key)) fail(key,'duplicate item')
    if (key.includes('.json#') && !same(literals(zh),literals(en))) fail(key,'IDs or numbers differ')
    units.set(key,{zh:digest(zh),en:digest(en),englishText:words(en)})
  }
  for (const [zh,en] of pairs) {
    if (!files.has(zh) || !files.has(en)) continue
    if (zh===en) {
      splitText(zh,read(zh),add)
      continue
    }
    aliases.set(en,zh)
    let source=read(zh)
    const translation=read(en)
    if (zh.endsWith('/SKILL.md')) {
      const name=zh.split('/')[1]
      const header=source.match(/^---\nname: (.+)\ndescription: (.+)\n---\n/)
      if (header?.[1]!==name || translation.startsWith('---')) throw Error(zh+' invalid skill registration')
      const sides=header[2].split(' | ')
      if (sides.length!==2) throw Error(zh+' bilingual description required')
      add(zh+'#description', ...sides)
      source=source.slice(header[0].length)
      const yaml='skills/'+name+'/agents/openai.yaml'
      if (!files.has(yaml)) fail(yaml,'missing skill metadata')
      else splitText(yaml,read(yaml),add)
    }
    add(zh,source,translation)
  }
  for (const file of ['doc/motions.json','doc/character.json']) {
    if (!files.has(file)) throw Error('missing '+file)
    structured(file,JSON.parse(read(file)),add,fail)
  }
  checkMarkdown(pairs,files,read,fail)
  return {units,aliases,files}
}

function change(old,current) {
  if (!old) return 'NEW'
  if (!current) return 'REMOVED'
  if (old.zh!==current.zh) return old.englishText===current.englishText ? 'ZH' : 'BOTH'
  if (old.en!==current.en) return 'EN'
  return ''
}

function run() {
  const [action,target,flag,reason,...extra]=process.argv.slice(2)
  const root=fileURLToPath(new URL('../',import.meta.url))
  const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true})
  const read=file=>decoder.decode(fs.readFileSync(path.join(root,file))).replace(/\r\n?/g,'\n')
  const errors=[]
  const fail=(file,message)=>errors.push(file+' '+message)
  const syncing=action==='sync'
  if (!['status','check','sync'].includes(action) || (!syncing && target) ||
      (syncing && (!target || target.startsWith('-'))) || extra.length ||
      (flag!==undefined && !['--unchanged','--remove'].includes(flag)) ||
      (flag==='--unchanged' ? !reason?.trim() || reason.startsWith('--') : reason!==undefined)) {
    throw Error('Usage: docs:status | docs:check | docs:sync -- <path[#field]> [--unchanged "reason" | --remove]')
  }
  const {units,aliases,files}=collect(root,read,fail)
  const original=read(record)
  const saved=JSON.parse(original)
  if (!saved || Object.keys(saved).some(k=>!['sourceLanguage','entries'].includes(k)) || saved.sourceLanguage!=='zh-CN' || !saved.entries || Array.isArray(saved.entries) ||
      typeof saved.entries!=='object') throw Error('Invalid '+record)
  const previous=new Map(Object.entries(saved.entries))
  for (const [key,entry] of previous) {
    if (!entry || ![entry.zh,entry.en,entry.englishText].every(hash=>/^[a-f0-9]{64}$/.test(hash)) ||
      Object.keys(entry).some(k=>!['zh','en','englishText','reason'].includes(k)) ||
      ('reason' in entry && (typeof entry.reason!=='string' || !entry.reason.trim()))) fail(key,'invalid record')
  }
  const keys=[...new Set([...units.keys(),...previous.keys()])].sort()
  const changed=keys.filter(k=>change(previous.get(k),units.get(k)))
  const describe=k=>{
    const file=fileOf(k)
    const pair=file.endsWith('.md') && !shared.includes(file) && file===k ? ' -> '+english(file) : ''
    return change(previous.get(k),units.get(k))+' '+k+pair
  }
  if (!syncing) {
    for (const k of changed) console.log(describe(k))
    if (errors.length) throw Error(errors.join('\n'))
    if (changed.length && action==='check') throw Error('Review changes with npm run docs:status')
    console.log(changed.length ? 'Review: '+changed.length : 'OK '+units.size+' bilingual items')
    return
  }
  if (errors.length) throw Error(errors.join('\n'))
  const name=aliases.get(target) || target
  const exact=name.includes('#')
  const selected=keys.filter(k=>exact ? k===name : fileOf(k)===name)
  if (!selected.length) throw Error('Unknown document or field: '+name)
  const pending=changed.filter(k=>selected.includes(k))
  const removed=!files.has(fileOf(name))
  if (removed!== (flag==='--remove') || (removed && exact)) throw Error('Use --remove only for a deleted document')
  if (flag==='--unchanged' && (pending.length!==1 || change(previous.get(pending[0]),units.get(pending[0]))!=='ZH')) {
    throw Error('Select exactly one Chinese-only change and give its reason')
  }
  if (!pending.length) return console.log('Already confirmed: '+name)
  for (const key of pending) {
    const unit=units.get(key)
    if (!unit) previous.delete(key)
    else {
      if (change(previous.get(key),unit)==='ZH' && !reason) {
        throw Error(key+' Chinese changed without English. Translate or explain with --unchanged "reason".')
      }
      previous.set(key,reason ? {...unit,reason:reason.trim()} : unit)
    }
  }
  const next={sourceLanguage:'zh-CN',entries:Object.fromEntries([...previous].sort(byName))}
  if (read(record)!==original) throw Error('Sync record changed during review. Retry.')
  const tmp=path.join(root,record+'.'+process.pid+'.tmp')
  fs.writeFileSync(tmp,JSON.stringify(next,null,2)+'\n',{flag:'wx'})
  try { fs.renameSync(tmp,path.join(root,record)) }
  finally { fs.rmSync(tmp,{force:true}) }
  console.log('Confirmed: '+pending.join(', '))
}

try { run() } catch (e) {
  console.error(e.message)
  process.exitCode=1
}
