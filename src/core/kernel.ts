// 宿主与侧栏共用的纯本地工具。构建时打进 client.js。YAML 留在 ops.ts。
import { assertArgs, type RunArgs } from './catalog.js'
import { lineDiff, toUnifiedDiff } from './diff.js'
import { md5 } from './md5.js'

export { lineDiff, toUnifiedDiff, foldDiffLines } from './diff.js'

interface BrowserGlobals {
  btoa(data: string): string
  atob(data: string): string
}

function browser(): BrowserGlobals {
  return globalThis as unknown as BrowserGlobals
}

function toHex(bytes: Uint8Array): string {
  let out = ''
  for (const b of bytes) out += b.toString(16).padStart(2, '0')
  return out
}

function bytesToB64(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return browser().btoa(s)
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = browser().atob(b64.trim())
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function utf8ToB64(text: string): string {
  return bytesToB64(new TextEncoder().encode(text))
}

function b64ToUtf8(b64: string): string {
  return new TextDecoder().decode(b64ToBytes(b64))
}

function utf8ToHex(text: string): string {
  return toHex(new TextEncoder().encode(text))
}

function hexToUtf8(hexText: string): string {
  const hex = hexText.trim().replace(/\s+/g, '')
  if (!/^[0-9a-fA-F]*$/.test(hex) || hex.length % 2) throw new Error('invalid hex')
  const bytes = new Uint8Array(hex.length / 2)
  for (let i = 0; i < bytes.length; i++) bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return new TextDecoder().decode(bytes)
}

function uuidV4(): string {
  const buf = new Uint8Array(16)
  globalThis.crypto.getRandomValues(buf)
  buf[6] = (buf[6] & 0x0f) | 0x40
  buf[8] = (buf[8] & 0x3f) | 0x80
  const hex = toHex(buf)
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

async function shaHex(name: 'SHA-1' | 'SHA-256' | 'SHA-512', text: string): Promise<string> {
  const buf = await globalThis.crypto.subtle.digest(name, new TextEncoder().encode(text))
  return toHex(new Uint8Array(buf))
}

async function hmacSha256(key: string, text: string): Promise<string> {
  const enc = new TextEncoder()
  const cryptoKey = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sig = await globalThis.crypto.subtle.sign('HMAC', cryptoKey, enc.encode(text))
  return toHex(new Uint8Array(sig))
}

async function deriveAesKey(passphrase: string, salt: Uint8Array) {
  const base = await globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  )
  return globalThis.crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: new Uint8Array(salt), iterations: 100000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
}

// 布局：salt(16) + iv(12) + tag(16) + ciphertext。与原先 Node cipher 的打包方式一致。
async function aesEncrypt(plain: string, passphrase: string): Promise<string> {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16))
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveAesKey(passphrase, salt)
  const cipher = new Uint8Array(
    await globalThis.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: new Uint8Array(iv) },
      key,
      new TextEncoder().encode(plain)
    )
  )
  const tag = cipher.subarray(cipher.length - 16)
  const enc = cipher.subarray(0, cipher.length - 16)
  const packed = new Uint8Array(16 + 12 + 16 + enc.length)
  packed.set(salt, 0)
  packed.set(iv, 16)
  packed.set(tag, 28)
  packed.set(enc, 44)
  return bytesToB64(packed)
}

async function aesDecrypt(payload: string, passphrase: string): Promise<string> {
  const buf = b64ToBytes(payload)
  if (buf.length < 16 + 12 + 16) throw new Error('ciphertext too short')
  const salt = buf.subarray(0, 16)
  const iv = buf.subarray(16, 28)
  const tag = buf.subarray(28, 44)
  const enc = buf.subarray(44)
  const data = new Uint8Array(enc.length + tag.length)
  data.set(enc, 0)
  data.set(tag, enc.length)
  const key = await deriveAesKey(passphrase, salt)
  const plain = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: new Uint8Array(iv) },
    key,
    data
  )
  return new TextDecoder().decode(plain)
}

function toCamel(s: string, pascal = false): string {
  const parts = s
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
  return parts
    .map((p, i) => {
      const lower = p.toLowerCase()
      if (i === 0 && !pascal) return lower
      return lower.charAt(0).toUpperCase() + lower.slice(1)
    })
    .join('')
}

function toSnake(s: string, sep = '_'): string {
  return s
    .replace(/([a-z0-9])([A-Z])/g, `$1${sep}$2`)
    .replace(/[^a-zA-Z0-9]+/g, sep)
    .replace(new RegExp(`${sep}+`, 'g'), sep)
    .replace(new RegExp(`^${sep}|${sep}$`, 'g'), '')
    .toLowerCase()
}

function titleCase(s: string): string {
  return s
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

function parseUnix(input: string, unit: 's' | 'ms' = 's'): Date {
  const n = Number(input.trim())
  if (!Number.isFinite(n)) throw new Error('invalid unix timestamp')
  const ms = unit === 'ms' || Math.abs(n) >= 1e12 ? n : n * 1000
  const d = new Date(ms)
  if (Number.isNaN(d.getTime())) throw new Error('invalid date')
  return d
}

function decodeJwt(token: string): string {
  const parts = token.trim().split('.')
  if (parts.length < 2) throw new Error('invalid JWT')
  const decodePart = (p: string) => {
    const b64 = p.replace(/-/g, '+').replace(/_/g, '/')
    const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
    return b64ToUtf8(pad)
  }
  let header: unknown
  let payload: unknown
  try {
    header = JSON.parse(decodePart(parts[0]))
    payload = JSON.parse(decodePart(parts[1]))
  } catch {
    throw new Error('JWT header/payload is not JSON')
  }
  return JSON.stringify({ header, payload, signature: parts[2] || null }, null, 2)
}

function convertBase(raw: string, fromBase: number, toBase: number): string {
  if (fromBase < 2 || fromBase > 36 || toBase < 2 || toBase > 36) {
    throw new Error('fromBase/toBase must be 2–36')
  }
  const digits = '0123456789abcdefghijklmnopqrstuvwxyz'
  let neg = false
  let body = raw.trim().toLowerCase()
  if (body.startsWith('-')) {
    neg = true
    body = body.slice(1)
  }
  if (!body) throw new Error('empty number')
  let value = 0n
  for (const ch of body) {
    const d = digits.indexOf(ch)
    if (d < 0 || d >= fromBase) throw new Error(`invalid digit "${ch}" for base ${fromBase}`)
    value = value * BigInt(fromBase) + BigInt(d)
  }
  if (toBase === 10) return (neg ? '-' : '') + value.toString(10)
  if (value === 0n) return '0'
  let out = ''
  let v = value
  while (v > 0n) {
    out = digits[Number(v % BigInt(toBase))] + out
    v = v / BigInt(toBase)
  }
  return neg ? '-' + out : out
}

function queryParse(raw: string): string {
  const q = raw.startsWith('?') ? raw.slice(1) : raw
  const obj: Record<string, string | string[]> = {}
  for (const part of q.split('&')) {
    if (!part) continue
    const eq = part.indexOf('=')
    const k = decodeURIComponent(eq >= 0 ? part.slice(0, eq) : part)
    const v = decodeURIComponent(eq >= 0 ? part.slice(eq + 1) : '')
    if (k in obj) {
      const cur = obj[k]
      obj[k] = Array.isArray(cur) ? [...cur, v] : [cur as string, v]
    } else obj[k] = v
  }
  return JSON.stringify(obj, null, 2)
}

function queryStringify(raw: string): string {
  const data = JSON.parse(raw) as Record<string, unknown>
  const parts: string[] = []
  for (const [k, v] of Object.entries(data)) {
    if (Array.isArray(v)) {
      for (const item of v) parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(item))}`)
    } else if (v != null) {
      parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    }
  }
  return parts.join('&')
}

/**
 * 执行一个纯本地动作。YAML 与翻译不在这里。
 */
export async function runTool(args: RunArgs): Promise<string> {
  const found = assertArgs(args)
  const tool = found.tool.id
  const action = found.action.id
  if (found.action.hostOnly) {
    throw new Error(`${tool}/${action} runs on the host only`)
  }
  const input = args.input

  switch (tool) {
    case 'json': {
      const raw = String(input)
      if (action === 'format') return JSON.stringify(JSON.parse(raw), null, 2)
      if (action === 'minify') return JSON.stringify(JSON.parse(raw))
      if (action === 'validate') {
        JSON.parse(raw)
        return 'valid'
      }
      break
    }
    case 'timestamp': {
      if (action === 'now') {
        const ms = Date.now()
        return JSON.stringify(
          {
            unix_s: Math.floor(ms / 1000),
            unix_ms: ms,
            iso: new Date(ms).toISOString(),
            local: new Date(ms).toString()
          },
          null,
          2
        )
      }
      if (action === 'to_datetime') {
        const unit = args.unit === 'ms' ? 'ms' : 's'
        const d = parseUnix(String(input), unit)
        return JSON.stringify(
          {
            unix_s: Math.floor(d.getTime() / 1000),
            unix_ms: d.getTime(),
            iso: d.toISOString(),
            local: d.toString()
          },
          null,
          2
        )
      }
      if (action === 'to_unix') {
        const raw = String(input).trim()
        const d = /^\d+$/.test(raw) ? parseUnix(raw, args.unit === 'ms' ? 'ms' : 's') : new Date(raw)
        if (Number.isNaN(d.getTime())) throw new Error('invalid datetime')
        const unit = args.unit === 'ms' ? 'ms' : 's'
        return String(unit === 'ms' ? d.getTime() : Math.floor(d.getTime() / 1000))
      }
      break
    }
    case 'uuid': {
      const count = Math.min(Math.max(Number(args.count) || 1, 1), 100)
      return Array.from({ length: count }, () => uuidV4()).join('\n')
    }
    case 'base64': {
      const raw = String(input)
      if (action === 'encode') return utf8ToB64(raw)
      return b64ToUtf8(raw)
    }
    case 'url': {
      const raw = String(input)
      if (action === 'encode') return encodeURIComponent(raw)
      return decodeURIComponent(raw)
    }
    case 'hash': {
      const raw = String(input)
      if (action === 'md5') return md5(raw)
      if (action === 'hmac_sha256') return hmacSha256(String(args.key), raw)
      const algo = action === 'sha1' ? 'SHA-1' : action === 'sha512' ? 'SHA-512' : 'SHA-256'
      return shaHex(algo, raw)
    }
    case 'aes': {
      const raw = String(input)
      const key = String(args.key)
      if (action === 'encrypt') return aesEncrypt(raw, key)
      return aesDecrypt(raw, key)
    }
    case 'hex': {
      const raw = String(input)
      if (action === 'to_hex') return utf8ToHex(raw)
      return hexToUtf8(raw)
    }
    case 'jwt':
      return decodeJwt(String(input))
    case 'text-case': {
      const raw = String(input)
      if (action === 'camel') return toCamel(raw, false)
      if (action === 'pascal') return toCamel(raw, true)
      if (action === 'snake') return toSnake(raw, '_')
      if (action === 'kebab') return toSnake(raw, '-')
      if (action === 'upper') return raw.toUpperCase()
      if (action === 'lower') return raw.toLowerCase()
      if (action === 'title') return titleCase(raw)
      break
    }
    case 'number-base': {
      const fromBase = Number(args.fromBase) || 10
      const toBase = Number(args.toBase) || 16
      return convertBase(String(input), fromBase, toBase)
    }
    case 'query-string': {
      const raw = String(input)
      if (action === 'parse') return queryParse(raw)
      return queryStringify(raw)
    }
    case 'diff': {
      const left = input == null ? '' : String(input)
      const right = args.inputB == null ? '' : String(args.inputB)
      return toUnifiedDiff(lineDiff(left, right))
    }
  }
  throw new Error(`unhandled ${tool}/${action}`)
}
