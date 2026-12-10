// 从 client.js 抽出 JSON 搜索函数，确认命中节点不会带上未命中的子树
import { readFileSync } from 'node:fs'

const src = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
const start = src.indexOf('function jsonChildPath')
const end = src.indexOf('function highlightText')
if (start < 0 || end < 0) throw new Error('json search functions not found')
const { collectJsonSearch } = new Function(
  src.slice(start, end) + '\nreturn { collectJsonSearch }'
)()

let failed = 0
function eq(name, actual, expected) {
  const left = JSON.stringify(actual)
  const right = JSON.stringify(expected)
  if (left !== right) {
    failed++
    console.error('FAIL', name)
    console.error('  actual  ', left)
    console.error('  expected', right)
  }
}

const data = {
  id: '1002',
  user: { name: 'Ann', code: '1002' },
  items: [{ id: 'x', note: 'Hello' }],
  body: { nested: { keep: false }, title: 'body text' }
}

const byValue = collectJsonSearch(data, '1002')
eq('value hits', byValue.hits, ['$.id', '$.user.code'])
eq('value visible', [...byValue.visible], ['$.id', '$.user.code', '$.user', '$'])

const byKey = collectJsonSearch(data, 'user')
eq('key hit does not reveal children', byKey.hits, ['$.user'])
eq('key visible', [...byKey.visible], ['$.user', '$'])

const nested = collectJsonSearch(data, 'Hello')
eq('leaf keeps ancestors', nested.hits, ['$.items[0].note'])
eq('leaf visible', [...nested.visible], ['$.items[0].note', '$.items[0]', '$.items', '$'])

const body = collectJsonSearch(data, 'body')
eq('container key does not reveal subtree', body.visible.has('$.body.nested'), false)
eq('container key stays visible', body.visible.has('$.body'), true)

if (failed) {
  console.error(failed + ' failed')
  process.exit(1)
}
console.log('json search ok')
