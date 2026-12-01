// 本地工具目录。devtools_list 原样交给模型；缺必填参数时 runTool 直接拒绝。

export type ToolId =
  | 'json'
  | 'timestamp'
  | 'uuid'
  | 'base64'
  | 'url'
  | 'hash'
  | 'aes'
  | 'hex'
  | 'jwt'
  | 'text-case'
  | 'number-base'
  | 'query-string'
  | 'diff'

export type ParamName = 'input' | 'inputB' | 'key' | 'count' | 'unit' | 'fromBase' | 'toBase'

export interface ActionParam {
  name: ParamName
  required: boolean
  description: string
}

export interface ToolAction {
  id: string
  summary: string
  params: ActionParam[]
  // 依赖 Node 包，不打进浏览器内核
  hostOnly?: boolean
}

export interface CatalogTool {
  id: ToolId
  summary: string
  actions: ToolAction[]
}

export interface RunArgs {
  tool: ToolId | string
  action: string
  input?: string
  inputB?: string
  key?: string
  count?: number
  unit?: 's' | 'ms'
  fromBase?: number
  toBase?: number
  timezone?: string
}

export interface ResolvedAction {
  tool: CatalogTool
  action: ToolAction
}

function req(name: ParamName, description: string): ActionParam {
  return { name, required: true, description }
}

function opt(name: ParamName, description: string): ActionParam {
  return { name, required: false, description }
}

const TEXT = req('input', 'Input text')
const UNIT = opt('unit', 's or ms; omitted means s. 13-digit values are treated as milliseconds')
const KEY = req('key', 'Secret used only for this call')

export const TOOL_CATALOG: CatalogTool[] = [
  {
    id: 'json',
    summary: 'JSON format/minify/validate and JSON↔YAML',
    actions: [
      { id: 'format', summary: 'Pretty-print JSON', params: [TEXT] },
      { id: 'minify', summary: 'Minify JSON', params: [TEXT] },
      { id: 'validate', summary: 'Return "valid" or throw', params: [TEXT] },
      { id: 'to_yaml', summary: 'JSON to YAML', params: [TEXT], hostOnly: true },
      { id: 'from_yaml', summary: 'YAML to JSON', params: [TEXT], hostOnly: true }
    ]
  },
  {
    id: 'timestamp',
    summary: 'Unix timestamp ↔ datetime (ms/s)',
    actions: [
      { id: 'now', summary: 'Current time as unix seconds, milliseconds, ISO, and local', params: [] },
      { id: 'to_datetime', summary: 'Unix timestamp to datetime fields', params: [TEXT, UNIT] },
      { id: 'to_unix', summary: 'Datetime or unix number to unix timestamp', params: [TEXT, UNIT] }
    ]
  },
  {
    id: 'uuid',
    summary: 'Generate UUID v4 (batch)',
    actions: [
      {
        id: 'v4',
        summary: 'UUID v4, one per line',
        params: [opt('count', 'How many, 1–100; omitted means 1')]
      }
    ]
  },
  {
    id: 'base64',
    summary: 'Base64 encode/decode (utf8)',
    actions: [
      { id: 'encode', summary: 'UTF-8 to Base64', params: [TEXT] },
      { id: 'decode', summary: 'Base64 to UTF-8', params: [TEXT] }
    ]
  },
  {
    id: 'url',
    summary: 'URL encode/decode component',
    actions: [
      { id: 'encode', summary: 'encodeURIComponent', params: [TEXT] },
      { id: 'decode', summary: 'decodeURIComponent', params: [TEXT] }
    ]
  },
  {
    id: 'hash',
    summary: 'Message digest / HMAC',
    actions: [
      { id: 'md5', summary: 'MD5 hex', params: [TEXT] },
      { id: 'sha1', summary: 'SHA-1 hex', params: [TEXT] },
      { id: 'sha256', summary: 'SHA-256 hex', params: [TEXT] },
      { id: 'sha512', summary: 'SHA-512 hex', params: [TEXT] },
      { id: 'hmac_sha256', summary: 'HMAC-SHA256 hex', params: [TEXT, KEY] }
    ]
  },
  {
    id: 'aes',
    summary: 'AES-256-GCM with PBKDF2 passphrase',
    actions: [
      { id: 'encrypt', summary: 'Encrypt to base64 (salt+iv+tag+ciphertext)', params: [TEXT, KEY] },
      { id: 'decrypt', summary: 'Decrypt that base64 payload', params: [TEXT, KEY] }
    ]
  },
  {
    id: 'hex',
    summary: 'UTF-8 ↔ hex',
    actions: [
      { id: 'to_hex', summary: 'UTF-8 to hex', params: [TEXT] },
      { id: 'from_hex', summary: 'Hex to UTF-8', params: [TEXT] }
    ]
  },
  {
    id: 'jwt',
    summary: 'Decode JWT header/payload (no verify)',
    actions: [{ id: 'decode', summary: 'Decode header and payload; signature is not verified', params: [TEXT] }]
  },
  {
    id: 'text-case',
    summary: 'Case conversion',
    actions: [
      { id: 'camel', summary: 'camelCase', params: [TEXT] },
      { id: 'pascal', summary: 'PascalCase', params: [TEXT] },
      { id: 'snake', summary: 'snake_case', params: [TEXT] },
      { id: 'kebab', summary: 'kebab-case', params: [TEXT] },
      { id: 'upper', summary: 'UPPER CASE', params: [TEXT] },
      { id: 'lower', summary: 'lower case', params: [TEXT] },
      { id: 'title', summary: 'Title Case', params: [TEXT] }
    ]
  },
  {
    id: 'number-base',
    summary: 'Convert integer between bases 2–36',
    actions: [
      {
        id: 'convert',
        summary: 'Convert an integer',
        params: [
          TEXT,
          opt('fromBase', 'Source base 2–36; omitted means 10'),
          opt('toBase', 'Target base 2–36; omitted means 16')
        ]
      }
    ]
  },
  {
    id: 'query-string',
    summary: 'Query string ↔ JSON object',
    actions: [
      { id: 'parse', summary: 'Query string to JSON', params: [TEXT] },
      { id: 'stringify', summary: 'JSON object to query string', params: [TEXT] }
    ]
  },
  {
    id: 'diff',
    summary: 'Line-based text diff (unified)',
    actions: [
      {
        id: 'compare',
        summary: 'Unified diff. Empty strings are allowed',
        params: [
          opt('input', 'Left text'),
          opt('inputB', 'Right text')
        ]
      }
    ]
  }
]

/**
 * 按工具 id 与动作 id 查找目录项
 */
export function resolveAction(toolId: string, actionId: string): ResolvedAction {
  const tool = TOOL_CATALOG.find((item) => item.id === toolId)
  if (!tool) throw new Error(`unknown tool: ${toolId}`)
  const action = tool.actions.find((item) => item.id === actionId)
  if (!action) {
    throw new Error(`unknown action "${actionId}" for ${toolId}; allowed: ${tool.actions.map((item) => item.id).join(', ')}`)
  }
  return { tool, action }
}

/**
 * 返回该动作缺少的必填参数名
 */
export function missingParams(action: ToolAction, args: RunArgs): string[] {
  const missing: string[] = []
  for (const param of action.params) {
    if (!param.required) continue
    const value = args[param.name]
    if (param.name === 'key') {
      if (value == null || String(value) === '') missing.push(param.name)
      continue
    }
    if (value == null) missing.push(param.name)
  }
  return missing
}

/**
 * 未知工具、未知动作或缺少必填参数时抛错
 */
export function assertArgs(args: RunArgs): ResolvedAction {
  const found = resolveAction(String(args.tool || ''), String(args.action || ''))
  const missing = missingParams(found.action, args)
  if (missing.length) {
    throw new Error(`missing required parameter "${missing.join(', ')}" for ${found.tool.id}/${found.action.id}`)
  }
  return found
}
