// 将 src/core/kernel.ts 打成 IIFE，嵌入 client.js，保证侧栏与宿主同一份算法
import * as esbuild from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const clientPath = join(root, 'client.js')
const entry = join(root, 'src/core/kernel.ts')

const START = '/* __KERNEL_SHARED_START__ */'
const END = '/* __KERNEL_SHARED_END__ */'

const bundled = await esbuild.build({
  entryPoints: [entry],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: '__DSH_DT_KERNEL__',
  platform: 'neutral',
  target: ['es2020'],
  minify: false
})

const iife = bundled.outputFiles[0].text.trim()
const block = [
  START,
  '// generated from src/core/kernel.ts — do not edit',
  iife,
  'var runTool = __DSH_DT_KERNEL__.runTool;',
  'var lineDiff = __DSH_DT_KERNEL__.lineDiff;',
  'var toUnifiedDiff = __DSH_DT_KERNEL__.toUnifiedDiff;',
  'var foldDiffLines = __DSH_DT_KERNEL__.foldDiffLines;',
  END
].join('\n')

let client = readFileSync(clientPath, 'utf8')
if (!client.includes(START) || !client.includes(END)) {
  throw new Error('client.js missing __KERNEL_SHARED__ markers')
}
client = client.replace(
  new RegExp(`${escapeRe(START)}[\\s\\S]*?${escapeRe(END)}`),
  () => block
)
writeFileSync(clientPath, client)
console.log('[embed-kernel] synced src/core/kernel.ts → client.js')

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
