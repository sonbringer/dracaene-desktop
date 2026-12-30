// Check the Markdown conventions in doc/documentation.md. No network or Git required.
import path from 'node:path/posix'

const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const ordered = values => [...values].sort()
const uncode = text => text.replace(/`([^`\n]+)`/g, ' ')
const link = /\[[^\]\n]*\]\(([^)\n]+)\)/g
const slug = title => title.trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}_ -]/gu, '').replace(/ /g, '-')
const inline = text => [...text.matchAll(/`([^`\n]+)`/g)].map(m => m[1])
const external = /^https?:\/\//

function headings(text) {
  const ids = []
  for (const [, title] of text.matchAll(/^#{1,6} +(.+)$/gm)) {
    const base = slug(title)
    let id = base
    for (let i = 1; ids.includes(id); i++) id = base + '-' + i
    ids.push(id)
  }
  return ids
}

function examples(text, fail) {
  const fences = []
  const prose = text.replace(/^```(\w*) *\n([\s\S]*?)^``` *$/gm, (_, lang, body) => {
    if (lang === 'mermaid') {
      // Preserve flow direction, node shapes, decisions and edges, translating labels.
      body = body.replace(/\[[^\]\n]+\]/g, '[]').replace(/\{[^}\n]+\}/g, '{}').replace(/\|[^|\n]+\|/g, '||')
    } else if (['sh', 'js', 'powershell'].includes(lang)) {
      const comment = lang === 'js' ? /(^|\s)\/\/.*$/gm : /(^|\s)#.*$/gm
      body = body.replace(comment, '').replace(/^ *\n/gm, '')
    }
    fences.push([lang, body.trim().replace(/[ \t]+$/gm, '')])
    return ''
  })
  if (/^```/m.test(prose)) fail('unclosed code block')
  return {prose, fences}
}

function tables(text, fail) {
  const shapes = []
  for (const block of text.match(/(?:^\|.*\|[ \t]*(?:\n|$))+/gm) || []) {
    const rows = block.trim().split('\n').map(line => uncode(line).trim().slice(1,-1).split('|'))
    const width = rows[0].length
    if (rows.length < 2 || rows.some(row => row.length !== width) ||
        rows[1].some(cell => !/^:?-{3,}:?$/.test(cell.trim()))) fail('malformed table')
    shapes.push([width, rows.length])
  }
  return shapes
}

function glossary(text, fail) {
  const terms = []
  for (const block of text.match(/^\| 中文 \| English \|.*\n(?:^\|.*\|(?:\n|$))+/gm) || []) {
    for (const row of block.trim().split('\n').slice(2)) {
      const [,zh,en,meaning] = row.split('|').map(x => x.trim())
      if (!zh || !en || !meaning || terms.some(([a,b]) => a === zh || b.toLowerCase() === en.toLowerCase())) {
        fail('invalid or duplicate glossary row ' + row)
      }
      terms.push([zh,en])
    }
  }
  if (!terms.length) fail('missing glossary')
  return terms
}

// Keep identifiers and numeric literals in prose. Ignore list counters, link URLs,
// inline code (compared separately), and punctuation such as a final period.
export function literals(text) {
  const plain = uncode(text).replace(link, m => m.split('](')[0]).replace(/^\s*(?:#+\s+)?\d+\.\s+/gm, '')
  const ids = plain.match(/(?<![a-zA-Z0-9_])(?:[A-Z]\d{2,}[a-z]?(?:@R\d+)?|R\d+)(?![a-zA-Z0-9_])/g) || []
  const numbers = plain.replaceAll('−','-').match(/(?<![a-zA-Z0-9_])-?\d+(?:\.\d+)*(?:°|%|(?=\b|[^\d]))/g) || []
  return ordered([...ids,...numbers])
}

export function checkMarkdown(pairs, files, read, fail) {
  const translations = new Map(pairs.filter(([a,b]) => a !== b))
  const reverse = new Map([...translations].map(([a,b]) => [b,a]))
  const contents = new Map()
  for (const file of files) {
    if (!file.endsWith('.md')) continue
    const parsed = examples(read(file), message => fail(file, message))
    contents.set(file, {...parsed, headings:headings(parsed.prose)})
  }

  function targets(file, text) {
    const links = []
    for (const [, raw] of uncode(text).matchAll(link)) {
      if (external.test(raw)) {
        links.push(raw)
        continue
      }
      const [relative, anchor] = decodeURIComponent(raw).split('#')
      const target = relative ? path.join(path.dirname(file), relative) : file
      if (relative.startsWith('/') || (!files.has(target) && ![...files].some(x => x.startsWith(target+'/')))) {
        fail(file, 'missing link target ' + raw)
      }
      let section = ''
      if (anchor) {
        const ids = contents.get(target)?.headings
        if (ids) {
          section = ids.indexOf(anchor)
          if (section < 0) fail(file, 'unknown anchor ' + raw)
        } else if (!/^L\d+(-L\d+)?$/.test(anchor)) fail(file, 'invalid source anchor ' + raw)
      }
      if (anchor && !contents.has(target)) section=anchor
      links.push([target, section])
    }
    return links
  }

  for (const [zh,en] of pairs) {
    if (!zh.endsWith('.md') || !contents.has(zh) || !contents.has(en)) continue
    const report = msg => fail(zh, msg)
    let left = contents.get(zh).prose, right = contents.get(en).prose
    if (zh === en) {
      if (zh==='AGENTS.md') {
        ;[left,right]=left.split('<!-- English -->')
      } else {
        const rows=left.split('\n').filter(line=>line.trim()).map(line=>line.split(' / '))
        left=rows.map(row=>row[0]).join('\n')
        right=rows.map(row=>row[1]).join('\n')
      }
    }
    function body(file, other, english) {
      const text = contents.get(file).prose.replace(/^---\n[\s\S]*?\n---\n\n?/, '')
      const href = path.relative(path.dirname(file), other)
      const toggle = english ? '[简体中文]('+href+') · English' : '简体中文 · [English]('+href+')'
      if (text.split('\n')[2] !== toggle) fail(file, 'expected language link '+toggle)
      return text.replace(toggle,'')
    }
    if (zh!==en) {
      left = body(zh,en,false)
      right = body(en,zh,true)
    }
    const prose = text => uncode(text).replace(link, ' ').replace(/<!--|-->/g,' ')
    if (!/\p{Script=Han}/u.test(prose(left)) || !/[a-zA-Z]{3}/.test(prose(right)) || left.trim() === right.trim()) {
      report('missing bilingual text')
    }
    const a = targets(zh,left), b = targets(en,right)
    const expected = a.map(t => {
      if (typeof t === 'string') return t.replace('/dracaene-desktop/blob/main/CONTRIBUTING.md','/dracaene-desktop/blob/main/CONTRIBUTING_EN.md')
      const [to, section] = t
      if (reverse.has(to)) report('Chinese page links to English '+to)
      return [translations.get(to) || to, section]
    })
    if (zh==='doc/framework.md') {
      if (!equal(glossary(left,report),glossary(right,report))) report('glossary term mismatch')
    }
    if (!equal(ordered(expected.map(x=>JSON.stringify(x))), ordered(b.map(x=>JSON.stringify(x))))) {
      report('link targets or sections differ in '+en)
    }
    if (!equal(tables(left,report),tables(right,report))) report('table structure differs')
    if (!equal(contents.get(zh).fences, contents.get(en).fences)) report('code block or diagram differs')
    const tokens = text => ordered(inline(text).map(s=>s.replace(/^(skills\/[^/]+\/SKILL)_EN\.md$/, '$1.md')))
    if (!equal(tokens(left),tokens(right))) report('inline code or command differs')
    if (!equal(literals(left),literals(right))) {
      report('IDs or numbers differ: '+literals(left).join(' ')+' <> '+literals(right).join(' '))
    }
  }
}
