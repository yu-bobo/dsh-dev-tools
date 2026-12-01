// 对照 Node crypto，确认内核哈希、编解码和旧 AES 密文还能解
import { createCipheriv, createDecipheriv, createHash, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto'
import { readFileSync, rmSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import * as esbuild from 'esbuild'

const bundled = fileURLToPath(new URL('./.tmp-ops.mjs', import.meta.url))
await esbuild.build({
  entryPoints: { ops: 'src/core/ops.ts' },
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: bundled,
  target: ['node20'],
  external: ['yaml']
})

let ops
try {
  ops = await import(pathToFileURL(bundled).href)
} finally {
  rmSync(bundled, { force: true })
}
const { runTool } = ops

let failed = 0
function eq(name, actual, expected) {
  if (actual !== expected) {
    failed++
    console.error('FAIL', name)
    console.error('  actual  ', actual)
    console.error('  expected', expected)
  }
}

async function throws(name, fn) {
  try {
    await fn()
    failed++
    console.error('FAIL', name, 'did not throw')
  } catch (e) {
    if (!String(e && e.message || e).includes('missing required parameter')) {
      failed++
      console.error('FAIL', name, e)
    }
  }
}

eq('md5', await runTool({ tool: 'hash', action: 'md5', input: 'hello' }), createHash('md5').update('hello', 'utf8').digest('hex'))
eq('md5-zh', await runTool({ tool: 'hash', action: 'md5', input: '你好' }), createHash('md5').update('你好', 'utf8').digest('hex'))
eq('sha256', await runTool({ tool: 'hash', action: 'sha256', input: 'hello' }), createHash('sha256').update('hello', 'utf8').digest('hex'))
eq('sha1', await runTool({ tool: 'hash', action: 'sha1', input: 'hello' }), createHash('sha1').update('hello', 'utf8').digest('hex'))
eq('sha512', await runTool({ tool: 'hash', action: 'sha512', input: 'hello' }), createHash('sha512').update('hello', 'utf8').digest('hex'))
eq(
  'hmac',
  await runTool({ tool: 'hash', action: 'hmac_sha256', input: 'hello', key: 'secret' }),
  createHmac('sha256', 'secret').update('hello', 'utf8').digest('hex')
)

const b64 = await runTool({ tool: 'base64', action: 'encode', input: '你好' })
eq('b64', b64, Buffer.from('你好', 'utf8').toString('base64'))
eq('b64-back', await runTool({ tool: 'base64', action: 'decode', input: b64 }), '你好')
eq('hex', await runTool({ tool: 'hex', action: 'to_hex', input: '你好' }), Buffer.from('你好', 'utf8').toString('hex'))
eq('hex-back', await runTool({ tool: 'hex', action: 'from_hex', input: 'e4bda0e5a5bd' }), '你好')

const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')
const payload = Buffer.from(JSON.stringify({ name: '你好' })).toString('base64url')
const jwt = await runTool({ tool: 'jwt', action: 'decode', input: `${header}.${payload}.sig` })
eq('jwt-name', JSON.parse(jwt).payload.name, '你好')

eq('base', await runTool({ tool: 'number-base', action: 'convert', input: '255', fromBase: 10, toBase: 16 }), 'ff')
eq('case', await runTool({ tool: 'text-case', action: 'camel', input: 'hello_world' }), 'helloWorld')
eq('json', await runTool({ tool: 'json', action: 'minify', input: '{ "a": 1 }' }), '{"a":1}')
eq('yaml', await runTool({ tool: 'json', action: 'to_yaml', input: '{"a":1}' }).then((s) => s.trim()), 'a: 1')
eq('diff', await runTool({ tool: 'diff', action: 'compare', input: 'a\nb', inputB: 'a\nb' }), 'identical')
eq('query', JSON.parse(await runTool({ tool: 'query-string', action: 'parse', input: 'a=1&a=2' })).a.join(','), '1,2')

const uuids = (await runTool({ tool: 'uuid', action: 'v4', count: 3 })).split('\n')
eq('uuid-count', String(uuids.length), '3')
eq('uuid-shape', /^[0-9a-f-]{36}$/.test(uuids[0]) ? 'ok' : uuids[0], 'ok')

await throws('hmac-key', () => runTool({ tool: 'hash', action: 'hmac_sha256', input: 'hello' }))
await throws('json-input', () => runTool({ tool: 'json', action: 'format' }))

function legacyEncrypt(plain, passphrase) {
  const salt = randomBytes(16)
  const iv = randomBytes(12)
  const key = pbkdf2Sync(passphrase, salt, 100000, 32, 'sha256')
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([salt, iv, tag, enc]).toString('base64')
}

function legacyDecrypt(payload, passphrase) {
  const buf = Buffer.from(payload.trim(), 'base64')
  const salt = buf.subarray(0, 16)
  const iv = buf.subarray(16, 28)
  const tag = buf.subarray(28, 44)
  const data = buf.subarray(44)
  const key = pbkdf2Sync(passphrase, salt, 100000, 32, 'sha256')
  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
}

const legacy = legacyEncrypt('你好 secret', 'pass phrase')
eq('aes-legacy', await runTool({ tool: 'aes', action: 'decrypt', input: legacy, key: 'pass phrase' }), '你好 secret')
const fresh = await runTool({ tool: 'aes', action: 'encrypt', input: 'round trip', key: 'pass phrase' })
eq('aes-fresh', legacyDecrypt(fresh, 'pass phrase'), 'round trip')

const client = readFileSync('client.js', 'utf8')
const outside = client.replace(/\/\* __KERNEL_SHARED_START__ \*\/[\s\S]*?\/\* __KERNEL_SHARED_END__ \*\//, '')
if (!client.includes('var runTool = __DSH_DT_KERNEL__.runTool;')) {
  failed++
  console.error('FAIL client.js missing embedded runTool')
}
if (outside.includes('function md5(') || outside.includes('function uuidV4(') || client.includes('__DIFF_SHARED_START__')) {
  failed++
  console.error('FAIL client.js still has a private copy of the kernel')
}

if (failed) {
  console.error(failed + ' failed')
  process.exit(1)
}
console.log('kernel checks passed')
