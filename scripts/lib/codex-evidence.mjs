import { posix, win32 } from 'node:path'

function pathStyle(value) {
  return /^[A-Za-z]:|^[/\\]{2}|\\/.test(value) ? win32 : posix
}

function normalizedPath(value, style = pathStyle(value)) {
  return style.resolve(value).toLowerCase()
}

export function assertOutsideRepo(repo, out, boundary = 'the repository') {
  const style = pathStyle(repo)
  const relative = style.relative(normalizedPath(repo, style), normalizedPath(out, style))
  if (!relative || (relative !== '..' && !relative.startsWith('..' + style.sep) && !style.isAbsolute(relative))) {
    throw new Error('The evidence output path must be outside ' + boundary + '.')
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const textLimit = 20_000
const truncation = '[truncated]'
const tokenCharacter = /[A-Za-z0-9.!#$%&'*+/=?^_\x60{|}~@\\[\]-]/
const emailAddress = /(?:[A-Z0-9!#$%&'*+/=?^_\x60{|}~-]|\\{0,4}\.|\[\.\]){1,64}\\{0,4}@[A-Z0-9-]{1,63}(?:(?:\\{0,4}\.|\[\.\])[A-Z0-9-]{1,63}){1,126}\b/gi

function dataUrlHeader() {
  return /data:[a-z0-9!#$&^_.+/-]{0,127};base64,/gi
}

function endOfBase64(value, start) {
  const base64 = /[A-Za-z0-9+/_=-]*/y
  base64.lastIndex = start
  base64.test(value)
  return base64.lastIndex
}

function imageOmission(value, start, end) {
  const padding = value[end - 1] === '=' ? (value[end - 2] === '=' ? 2 : 1) : 0
  const bytes = Math.max(0, Math.floor((end - start) * 3 / 4) - padding)
  return '[image omitted, ' + Math.ceil(bytes / 1024) + ' KB]'
}

function previewText(value, limit = textLimit, start = 0, end = value.length) {
  const header = dataUrlHeader()
  let preview = ''
  while (start < end && preview.length < limit) {
    const stop = Math.min(end, start + limit - preview.length)
    header.lastIndex = start
    const match = header.exec(value)
    if (!match || match.index >= stop) {
      let prefixEnd = stop
      if (stop < end && tokenCharacter.test(value[stop])) {
        // Drop a token split by the excerpt boundary, such as the start of an email or credential.
        while (prefixEnd > start && tokenCharacter.test(value[prefixEnd - 1])) prefixEnd--
      }
      preview += value.slice(start, prefixEnd)
      start = stop
      break
    }
    const after = Math.min(end, endOfBase64(value, header.lastIndex))
    const marker = imageOmission(value, header.lastIndex, after)
    const prefixEnd = Math.min(match.index, start + limit - preview.length - marker.length)
    if (prefixEnd < match.index) {
      return preview + value.slice(start, Math.max(start, prefixEnd)) + marker + ' ' + truncation
    }
    preview += value.slice(start, match.index) + marker
    start = after
  }
  return start < end ? preview + ' ' + truncation : preview
}

export function redact(value, home) {
  value = previewText(value)
  if (home) {
    const normalized = home.replace(/(?<![\\/])[\\/]+$/, '')
    if (normalized) {
      const homePattern = normalized.split(/[\\/]+/).map(escapeRegex).join('[/\\\\]{1,4}')
      value = value.replace(new RegExp(homePattern + '(?=$|[/\\\\\\"\'\\s,;:)\\]])', 'gi'), '~')
    }
  }
  value = value
    .replace(/((["'])authorization\2[ \t]*[:=][ \t]*)(["'])(?:\\[^\r\n]|(?!\3)[^\\\r\n])*/gi, '$1$3[redacted]')
    .replace(/(\\"authorization\\"[ \t]*:[ \t]*\\")(?:(?!\\")[^\r\n])*/gi, '$1[redacted]')
    .replace(/(\bauthorization[ \t]*:[ \t]*)[^\r\n]*/gi, '$1[redacted]')
    .replace(/\bBearer[ \t]+[A-Za-z0-9_.~+/=-]+/gi, 'Bearer [redacted]')
    .replace(/\b(?:ghp_|gho_|github_pat_|sk-)[A-Za-z0-9_-]+/gi, '[redacted-token]')
  if (value.includes('@')) value = value.replace(emailAddress, '[redacted-email]')
  return value
    .replace(/(?<![A-Za-z0-9_-])[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{6,}/g, '[redacted-token]')
    .replace(/\+91\)?[ .-]{0,3}(?:\d{5}[ .-]{0,3}\d{5}|\d{3}[ .-]{0,3}\d{3}[ .-]{0,3}\d{4})\b|\b[6-9]\d{4}[ .-]\d{5}\b|(?<!\d)\d{10,}/g, '[redacted-phone]')
}

export const tokenFields = [
  'input_tokens', 'cached_input_tokens', 'output_tokens', 'reasoning_output_tokens', 'total_tokens',
]
const featureNames = ['cli', 'skills', 'subAgents', 'mcpTools', 'webSearch']

function emptyTokens() {
  return Object.fromEntries(tokenFields.map(field => [field, 0]))
}

function sumTokens(target, source) {
  for (const field of tokenFields) target[field] += source[field]
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function readJson(value) {
  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}

function time(value) {
  return typeof value === 'string' ? Date.parse(value) : NaN
}

function binaryOmission(part) {
  if (['input_image', 'output_image', 'image'].includes(part?.type)) {
    const url = part.image_url?.url ?? part.image_url
    if (typeof url === 'string') {
      const header = dataUrlHeader()
      if (header.exec(url)?.index === 0) {
        return imageOmission(url, header.lastIndex, endOfBase64(url, header.lastIndex))
      }
    }
    return typeof part.data === 'string' ? imageOmission(part.data, 0, part.data.length) : '[image omitted]'
  }
  if (['input_audio', 'output_audio', 'audio', 'input_file', 'file', 'blob'].includes(part?.type) ||
      (part?.type === 'resource' && typeof part.resource?.blob === 'string')) {
    return '[binary content omitted]'
  }
  return null
}

function* contentParts(content, acceptedTypes) {
  if (typeof content === 'string') {
    yield { text: content }
  } else if (Array.isArray(content)) {
    for (const part of content) {
      const omitted = binaryOmission(part)
      if (omitted) yield { text: omitted, binary: true }
      else if (acceptedTypes.includes(part?.type) && typeof part.text === 'string') yield { text: part.text }
    }
  }
}

function contentText(content) {
  let text = ''
  for (const part of contentParts(content, ['input_text', 'output_text', 'text'])) {
    if (text.length >= textLimit) return text + '\n' + truncation
    const separator = text ? '\n' : ''
    text += separator + previewText(part.text, textLimit - text.length - separator.length)
  }
  return text
}

function structuredText(value) {
  return JSON.stringify(value, (field, part) => {
    if (field === 'encrypted_content') return undefined
    if (part?.type === 'reasoning') return '[reasoning recorded]'
    return binaryOmission(part) ?? (typeof part === 'string' ? previewText(part) : part)
  }) ?? ''
}

function toolInput(payload) {
  const raw = payload.arguments ?? payload.input
  const args = typeof raw === 'string' ? readJson(raw) : raw
  const command = args?.cmd ?? args?.command ?? args?.argv
  if (typeof command === 'string') return previewText(command)
  if (Array.isArray(command)) return previewText(command.map(structuredText).join(' '))
  return previewText(isRecord(args) || Array.isArray(args) ? structuredText(args) : (raw ?? '').toString())
}

function toolOutput(output, clean) {
  const parts = Array.isArray(output) || typeof output === 'string'
    ? contentParts(output, ['text', 'input_text', 'output_text'])
    : [{ text: structuredText(output) }]
  const lines = []
  let textLines = 0
  let omittedText = false
  for (const { text, binary } of parts) {
    if (binary) {
      // An attachment can follow four or more lines of tool metadata.
      lines.push(text)
      continue
    }
    let start = 0
    while (start <= text.length) {
      if (textLines === 4) {
        if (!omittedText) lines.push('… (more output omitted)')
        omittedText = true
        break
      }
      const newline = text.indexOf('\n', start)
      const end = newline < 0 ? text.length : newline
      lines.push(previewText(text, 300, start, end > start && text[end - 1] === '\r' ? end - 1 : end))
      textLines++
      if (newline < 0) break
      start = newline + 1
    }
  }
  return clean(lines.join('\n'))
}

function noteTool(features, qualifiedName) {
  const name = qualifiedName.split(/[./]/).at(-1)
  if (/^collaboration[./]/.test(qualifiedName) || /^(?:spawn_agent|wait_agent|followup_task|list_agents|interrupt_agent|close_agent|resume_agent)$/.test(name)) {
    features.subAgents.add(qualifiedName)
  }
  if (/^mcp(?:__|[./])/.test(qualifiedName)) features.mcpTools.add(qualifiedName)
  if (/^(?:web__run|web[./]run|web_search(?:_call)?|mcp__.*search_service(?:__.*)?)$/.test(qualifiedName)) {
    features.webSearch.add(qualifiedName)
  }
}

function noteToolFeatures(features, name, command) {
  noteTool(features, name)
  const wrapper = /^(?:functions[./])?exec$/.test(name)
  if (wrapper) {
    for (const match of command.matchAll(/\btools\.([a-zA-Z][\w]*)\s*\(/g)) noteTool(features, match[1])
  }
  if (!wrapper && !/(?:^|[./])(?:exec_command|shell_command)$/.test(name)) return
  const code = wrapper ? command.replace(/\\n(?=[\t &]*\b(?:codex|Get-Content|cat)\b)/gi, '\n') : command
  for (const [, action, resume] of code.matchAll(/(?:^|[\n;|&]|\bcmd[ \t]*:[ \t]*["'`])[ \t]*(?:&[ \t]*)?codex(?:\.exe)?[ \t]+(exec|review)\b(?:[ \t]+(resume)\b)?/gim)) {
    features.cli.add('codex ' + action + (resume ? ' resume' : ''))
  }
  for (const [read] of code.matchAll(/\b(?:Get-Content|cat|sed|head|readFile(?:Sync)?|skills\.read)\b[^\r\n;|]*/gi)) {
    for (const [, skill] of read.matchAll(/(?:^|[/\\])([a-z0-9][a-z0-9-]+)[/\\]+SKILL\.md\b/gi)) {
      features.skills.add(skill.toLowerCase())
    }
  }
}

function readTokens(value) {
  if (!isRecord(value) || !Number.isSafeInteger(value.total_tokens) || value.total_tokens < 0) return null
  return Object.fromEntries(tokenFields.map(field => [
    field, Number.isSafeInteger(value[field]) && value[field] >= 0 ? value[field] : 0,
  ]))
}

function trackUsage(usage, previous, current, model, effort) {
  if (tokenFields.some(field => current[field] < previous[field])) {
    usage.length = 0
    previous = emptyTokens()
  }
  const delta = Object.fromEntries(tokenFields.map(field => [field, current[field] - previous[field]]))
  if (!Object.values(delta).some(Boolean)) return
  let group = usage.find(group => group.model === model && group.effort === effort)
  if (!group) {
    group = { model, effort, tokens: emptyTokens() }
    usage.push(group)
  }
  sumTokens(group.tokens, delta)
}

export function parseRollout(text, { repo, home, since }) {
  const clean = value => redact(value, home)
  const repoPath = normalizedPath(repo)
  const models = new Set()
  const efforts = new Set()
  const approvalPolicies = new Set()
  const sandboxPolicies = new Set()
  const features = Object.fromEntries(featureNames.map(key => [key, new Set()]))
  const entries = []
  const toolNames = new Map()
  const usage = []
  let id, cliVersion, model, effort, tokens
  let start = Infinity
  let end = -Infinity
  let matchesRepo = false
  let malformedLines = 0
  let userTurns = 0
  let toolCalls = 0

  for (const line of text.replace(/^\uFEFF/, '').split('\n')) {
    if (!line.trim()) continue
    const record = readJson(line)
    if (!isRecord(record) || typeof record.type !== 'string' || !isRecord(record.payload)) {
      malformedLines++
      continue
    }
    const { type, payload } = record
    const timestamp = time(record.timestamp)
    if (Number.isFinite(timestamp)) {
      start = Math.min(start, timestamp)
      end = Math.max(end, timestamp)
    }
    if ((type === 'session_meta' || type === 'turn_context') && typeof payload.cwd === 'string') {
      matchesRepo ||= normalizedPath(payload.cwd) === repoPath
    }
    if (type === 'session_meta') {
      id ??= payload.id ?? payload.session_id
      if (typeof payload.cli_version === 'string') cliVersion ??= clean(payload.cli_version)
      const source = payload.source
      if (source === 'exec' || (!source && payload.originator === 'codex_exec')) features.cli.add('codex exec')
      if (source === 'exec_resume' || source === 'exec resume') features.cli.add('codex exec resume')
      if (source === 'review' || source?.subagent === 'review') features.cli.add('codex review')
      if (source?.subagent || payload.parent_thread_id) features.subAgents.add('sub-agent session')
    }
    if (type === 'turn_context') {
      const settings = payload.collaboration_mode?.settings
      const contextModel = payload.model ?? settings?.model
      const contextEffort = payload.effort ?? payload.reasoning_effort ?? settings?.reasoning_effort
      model = typeof contextModel === 'string' ? clean(contextModel) : undefined
      effort = typeof contextEffort === 'string' ? clean(contextEffort) : undefined
      if (model) models.add(model)
      if (effort) efforts.add(effort)
      if (typeof payload.approval_policy === 'string') approvalPolicies.add(clean(payload.approval_policy))
      const sandbox = payload.sandbox_policy
      const sandboxType = typeof sandbox === 'string' ? sandbox : sandbox?.type
      if (typeof sandboxType === 'string') sandboxPolicies.add(clean(sandboxType))
    }
    if (type === 'event_msg' && payload.type === 'token_count') {
      const current = readTokens(payload.info?.total_token_usage)
      if (current) {
        trackUsage(usage, tokens ?? emptyTokens(), current, model, effort)
        tokens = current
      }
    }
    if (type === 'event_msg' && ['entered_review_mode', 'EnteredReviewMode'].includes(payload.item?.type ?? payload.type)) {
      features.cli.add('codex review')
    }
    if (type !== 'response_item') continue
    const at = Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null
    if (payload.type === 'reasoning') entries.push({ at, type: 'reasoning' })
    if (payload.type === 'message' && ['user', 'assistant'].includes(payload.role)) {
      if (payload.role === 'user') userTurns++
      entries.push({ at, type: 'message', role: payload.role, text: clean(contentText(payload.content)) })
    }
    if (payload.type === 'function_call' || payload.type === 'custom_tool_call') {
      const name = [payload.namespace, payload.name].filter(value => typeof value === 'string' && value).join('/') || 'unknown'
      const command = toolInput(payload)
      noteToolFeatures(features, name, command)
      const safeName = clean(name)
      if (typeof payload.call_id === 'string') toolNames.set(payload.call_id, safeName)
      entries.push({ at, type: 'tool', name: safeName, command: clean(command) })
      toolCalls++
    }
    if (payload.type === 'function_call_output' || payload.type === 'custom_tool_call_output') {
      entries.push({ at, type: 'output', name: toolNames.get(payload.call_id), text: toolOutput(payload.output, clean) })
    }
    if (payload.type === 'web_search_call') {
      features.webSearch.add('web_search_call')
      entries.push({ at, type: 'tool', name: 'web_search_call', command: clean(structuredText(payload.action ?? {})) })
      toolCalls++
    }
  }

  if (!matchesRepo || !Number.isFinite(start) || (since && end < time(since))) return null
  if (typeof id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(id)) return null
  // UUIDs are public evidence identifiers. Other identifiers still have to pass redaction.
  if (!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id) && clean(id) !== id) return null

  return {
    id, start: new Date(start).toISOString(), end: new Date(end).toISOString(), cliVersion,
    models: [...models], efforts: [...efforts], approvalPolicies: [...approvalPolicies], sandboxPolicies: [...sandboxPolicies],
    userTurns, toolCalls, tokens: tokens ?? null,
    features: Object.fromEntries(featureNames.map(key => [key, [...features[key]].sort().map(clean)])),
    entries, usage, malformedLines,
  }
}

export function summarizeSessions(sessions) {
  const overall = {
    sessions: sessions.length, sessionsWithUsage: 0, userTurns: 0, toolCalls: 0, tokens: emptyTokens(),
  }
  const byModel = new Map()
  const byEffort = new Map()
  for (const session of sessions) {
    overall.userTurns += session.userTurns
    overall.toolCalls += session.toolCalls
    if (session.tokens) {
      overall.sessionsWithUsage++
      sumTokens(overall.tokens, session.tokens)
    }
    for (const group of session.usage) {
      for (const [bucket, key] of [[byModel, group.model], [byEffort, group.effort]]) {
        const label = key ?? 'Unattributed'
        if (!bucket.has(label)) bucket.set(label, emptyTokens())
        sumTokens(bucket.get(label), group.tokens)
      }
    }
  }
  return { overall, byModel: Object.fromEntries(byModel), byEffort: Object.fromEntries(byEffort) }
}
