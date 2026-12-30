// Read the design catalog without loading a model or changing the runtime.
const assert = require('node:assert/strict')
const label = item => item.id + '@R' + item.revision

function catalog(entries) {
  const byId = new Map()
  const consumers = new Map()
  for (const item of entries) {
    const {id, revision, type} = item
    assert.ok(typeof id === 'string' && /^[A-Za-z][A-Za-z0-9_-]*$/.test(id), '无效 ID')
    assert.ok(!byId.has(id), '重复 ID ' + id)
    assert.ok(Number.isSafeInteger(revision) && revision > 0, id + ' 版本无效')
    assert.ok(type === 'pose' || type === 'motion', id + ' 类型无效')
    assert.ok(Array.isArray(item.uses), id + ' 缺少 uses')
    byId.set(id, item)
    consumers.set(id, [])
  }
  const visiting = new Set(), checked = new Set()
  function validate(item) {
    if (checked.has(item.id)) return
    assert.ok(!visiting.has(item.id), item.id + ' 存在循环依赖')
    visiting.add(item.id)
    const seen = new Set()
    for (const ref of item.uses) {
      const source = byId.get(ref.id)
      const edge = label(item) + ' → ' + label(ref)
      assert.ok(source && source.revision === ref.revision, edge + ' 未收录或版本不符')
      assert.ok(!seen.has(ref.id), edge + ' 重复引用')
      assert.ok(['full','partial'].includes(ref.mode) &&
        typeof ref.detail === 'string' && ref.detail.trim(), edge + ' 复用范围无效')
      seen.add(ref.id)
      consumers.get(ref.id).push(item)
      validate(source)
    }
    visiting.delete(item.id)
    checked.add(item.id)
  }
  for (const entry of entries) validate(entry)
  function impact(id) {
    assert.ok(byId.has(id), '未收录 ' + id)
    const affected = new Set(consumers.get(id))
    for (const item of affected) {
      for (const other of consumers.get(item.id)) affected.add(other)
    }
    return [...affected]
  }
  return {byId, impact}
}

function report(entries, settings, id) {
  const {byId, impact} = catalog(entries)
  const describe = item => label(item) + ' ' + item.name
  if (!id) return entries.map(describe).join('\n')
  const affected = impact(id)
  const target = byId.get(id)
  const inputs = {headPat:settings.headPat, manual:settings.manual,
    shortcut:[settings.shortcut], 'auto.pool':settings.auto.pool}
  const lines = [describe(target)]
  for (const ref of target.uses) lines.push('  复用 ' + label(ref) + ' ' + ref.mode + ' ' + ref.detail)
  for (const item of affected) {
    const direct = item.uses.find(ref => ref.id === id)
    lines.push('  ' + (direct ? '直接影响 ' : '间接影响 ') + describe(item) +
      (direct ? ' ' + direct.mode + ' ' + direct.detail : ''))
  }
  for (const item of [target, ...affected]) {
    const routes = Object.keys(inputs).filter(key => inputs[key].includes(item.id))
    if (routes.length) lines.push('  触发配置 ' + item.id + ' ' + routes.join(', '))
  }
  return lines.join('\n')
}

if (require.main === module) {
  try {
    console.log(report(require('../../doc/motions.json').motions,
      require('../../desktop/runtime/settings.json'), process.argv[2]))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
module.exports = {catalog, report}
