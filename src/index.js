/**
 * dsh-workspace-groups — Host half.
 *
 * Owns one thing: the durable group membership of workspaces. The browser
 * half renders the groups; this half persists them so they survive a restart,
 * a browser change, and a port change.
 *
 *   GET  /api/workspace-groups  -> { version: 1, groups: GroupRecord[] }
 *   PUT  /api/workspace-groups  <- { version: 1, groups: GroupRecord[] }
 *
 * The file lives at `$DSH_HOME/workspace-groups.json` (default `~/.dsh`).
 * Writes are atomic (temp file + rename) and the body is bounded.
 */
import { copyFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

/** Stable cordis plugin name. */
export const name = 'workspace-groups'

/** The web server must exist before the route can mount. */
export const inject = ['webServer']

/** Route path shared with the browser half. */
const ROUTE = '/api/workspace-groups'

/** Largest body we accept; the state is a short list of ids and titles. */
const MAX_BODY_BYTES = 256 * 1024

/** A group is a name plus the workspaces it holds, in display order. */
function normalizeGroup(raw) {
  if (raw === null || typeof raw !== 'object') return undefined
  const title = typeof raw.title === 'string' ? raw.title.trim() : ''
  const id = typeof raw.id === 'string' && raw.id !== '' ? raw.id : undefined
  if (id === undefined) return undefined
  const workspaceIds = Array.isArray(raw.workspaceIds)
    ? [...new Set(raw.workspaceIds.filter(entry => typeof entry === 'string' && entry !== ''))]
    : []
  return { id, title: title === '' ? 'Группа' : title, workspaceIds, collapsed: raw.collapsed === true }
}

/** Coerce any stored payload into the current shape. */
function normalizeState(raw) {
  const groups = Array.isArray(raw?.groups) ? raw.groups.map(normalizeGroup).filter(entry => entry !== undefined) : []
  const seen = new Set()
  const unique = []
  for (const group of groups) {
    if (seen.has(group.id)) continue
    seen.add(group.id)
    unique.push(group)
  }
  return { version: 1, groups: unique }
}

/** Directory that holds the profile's own state. */
function stateFile() {
  const home = process.env.DSH_HOME !== undefined && process.env.DSH_HOME !== ''
    ? process.env.DSH_HOME
    : join(homedir(), '.dsh')
  return join(home, 'workspace-groups.json')
}

/**
 * Read the state. A missing file is an empty state; an unreadable or corrupt
 * file is preserved next to the original before the empty state takes over, so
 * a damaged file is never silently overwritten.
 */
function readState(file) {
  let text
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    return { version: 1, groups: [] }
  }
  try {
    return normalizeState(JSON.parse(text))
  } catch {
    try {
      copyFileSync(file, `${file}.corrupt-${Date.now()}`)
    } catch {
      // Backing up is best effort; the empty state still answers the read.
    }
    return { version: 1, groups: [] }
  }
}

/** Replace the state atomically so an interrupted write leaves the old file. */
function writeState(file, state) {
  const directory = dirname(file)
  mkdirSync(directory, { recursive: true })
  // A unique, exclusive temporary file (0600) instead of a predictable name:
  // a planted symlink or a second writer cannot redirect or hijack the write.
  const temporary = join(
    directory,
    `.workspace-groups.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`,
  )
  writeFileSync(temporary, `${JSON.stringify(state, null, 2)}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
  renameSync(temporary, file)
}

/** How long one request body may take before it is dropped. */
const BODY_TIMEOUT_MS = 10_000

/** IPv4 127/8 predicate. */
function isIPv4Loopback(value) {
  const parts = value.split('.')
  return parts.length === 4
    && parts[0] === '127'
    && parts.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255)
}

/**
 * The route answers the local GUI only. An in-process bridge request may carry
 * no socket address; anything else must be loopback.
 */
function isLocalSocket(request) {
  const address = request.socket?.remoteAddress
  if (address === undefined || address === null || address === '') return false
  const normalized = address.toLowerCase()
  if (normalized === '::1') return true
  if (normalized.startsWith('::ffff:')) return isIPv4Loopback(normalized.slice('::ffff:'.length))
  return isIPv4Loopback(normalized)
}

/** Loopback names accepted in the Host header. */
function isLoopbackHost(value) {
  const host = String(value ?? '').toLowerCase()
  if (host === 'localhost' || host === '::1' || host === '[::1]') return true
  return isIPv4Loopback(host)
}

/**
 * Exact plugin routes bypass the host's own `/api` browser-trust fence, so the
 * plugin enforces one: loopback peer (when there is a socket), Host naming this
 * very port on a loopback name — which is what DNS rebinding breaks — no
 * cross-site fetch context, and a same-origin Origin on writes.
 */
function isTrustedRequest(request) {
  const address = request.socket?.remoteAddress
  const hasSocket = !(address === undefined || address === null || address === '')
  if (hasSocket && !isLocalSocket(request)) return false
  const host = request.headers.host
  if (typeof host !== 'string' || host === '') return false
  const match = /^(\[[^\]]+\]|[^:]+):(\d+)$/.exec(host)
  if (match === null) return false
  if (!isLoopbackHost(match[1])) return false
  const localPort = request.socket?.localPort
  if (hasSocket && typeof localPort === 'number' && String(localPort) !== match[2]) return false
  const site = request.headers['sec-fetch-site']
  if (typeof site === 'string' && (site === 'cross-site' || site === 'same-site')) return false
  const origin = request.headers.origin
  if ((request.method ?? 'GET').toUpperCase() !== 'GET' && typeof origin !== 'string') return false
  if (typeof origin === 'string') {
    try {
      if (new URL(origin).host !== host) return false
    } catch {
      return false
    }
  }
  return true
}

/** Answer one JSON response. */
function sendJson(response, status, payload, options = {}) {
  const body = `${JSON.stringify(payload)}\n`
  const headers = {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
    vary: 'Origin',
  }
  if (options.allow !== undefined) headers.allow = options.allow
  response.writeHead(status, headers)
  if (options.head === true) {
    response.end()
    return
  }
  response.end(body)
}

/** Rejection carrying the status the route should answer with. */
function httpError(status, message) {
  return Object.assign(new Error(message), { status })
}

/** Read a bounded request body as UTF-8 text. */
function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let settled = false
    const settle = (fn, value) => {
      if (settled) return
      settled = true
      fn(value)
    }
    const timer = setTimeout(() => {
      settle(reject, httpError(408, 'body timeout'))
      request.destroy()
    }, BODY_TIMEOUT_MS)
    const clear = () => clearTimeout(timer)
    request.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        settle(reject, httpError(413, 'body too large'))
        // Drop the connection instead of draining an oversized body.
        request.destroy()
        clear()
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => { clear(); settle(resolve, Buffer.concat(chunks).toString('utf8')) })
    request.on('error', (error) => { clear(); settle(reject, error) })
    request.on('close', clear)
  })
}

/** Route handler: GET/HEAD reads the state, PUT/POST replaces it. */
async function handle(ctx, request, response) {
  if (!isTrustedRequest(request)) {
    sendJson(response, 403, { error: 'local same-origin requests only' })
    return
  }
  const method = request.method ?? 'GET'
  const file = stateFile()

  if (method === 'GET' || method === 'HEAD') {
    sendJson(response, 200, readState(file), { head: method === 'HEAD' })
    return
  }
  if (method !== 'PUT' && method !== 'POST') {
    sendJson(response, 405, { error: 'method not allowed' }, { allow: 'GET, HEAD, PUT, POST' })
    return
  }
  // A JSON body cannot be produced by a cross-site form, so this also blocks
  // the simple-request CSRF path that needs no preflight.
  const contentType = String(request.headers['content-type'] ?? '').toLowerCase()
  if (!contentType.startsWith('application/json')) {
    sendJson(response, 415, { error: 'content-type must be application/json' })
    return
  }
  try {
    const text = await readBody(request)
    let parsed
    try {
      parsed = text === '' ? {} : JSON.parse(text)
    } catch {
      // A malformed body is the caller's fault, not a server failure.
      throw httpError(400, 'body must be valid JSON')
    }
    const state = normalizeState(parsed)
    writeState(file, state)
    sendJson(response, 200, { ok: true, ...state })
  } catch (error) {
    const status = typeof error?.status === 'number' ? error.status : 500
    if (status >= 500) {
      // The state file could not be written: that is ours, so it must be
      // visible in the log rather than looking like a bad request.
      ctx.logger?.warn?.(`workspace-groups: state write failed: ${String(error?.stack ?? error)}`)
    }
    sendJson(response, status, { error: String(error?.message ?? error) })
  }
}

/**
 * Mount the route; removing the plugin removes it again.
 * @param ctx - Host context.
 */
export function apply(ctx) {
  try {
    ctx.effect(
      () => ctx.webServer.register({
        kind: 'exact',
        path: ROUTE,
        handler: (request, response) => handle(ctx, request, response),
      }),
      'workspace-groups: /api/workspace-groups route',
    )
  } catch (error) {
    // Another row already serves this path (a duplicated install): keep the
    // profile alive and report instead of taking the Host down.
    const message = `[dsh-workspace-groups] route not registered: ${String(error?.message ?? error)}`
    if (ctx.logger?.warn !== undefined) ctx.logger.warn(message)
    else console.warn(message)
  }
}
