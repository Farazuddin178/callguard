import { mkdirSync, lstatSync, readFileSync, readdirSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { assertOutsideRepo, parseRollout, summarizeSessions, tokenFields } from './lib/codex-evidence.mjs'

const repo = fileURLToPath(new URL('../', import.meta.url))
const home = homedir()

function statIfPresent(path) {
  try {
    return lstatSync(path)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    return null
  }
}

function canonical(path) {
  if (statIfPresent(path)) return realpathSync(path)
  const parent = dirname(path)
  if (parent === path) throw new Error('Cannot resolve the filesystem root for the evidence pack.')
  return join(canonical(parent), basename(path))
}

function* rollouts(directory) {
  const entries = readdirSync(directory, { withFileTypes: true })
  entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
  for (const entry of entries) {
    const { name } = entry
    const path = join(directory, name)
    if (entry.isDirectory()) yield* rollouts(path)
    if (entry.isFile() && /^rollout-.*\.jsonl$/i.test(name)) yield path
  }
}

function collectSessions(sessionRoot, since) {
  const root = statIfPresent(sessionRoot)
  if (!root?.isDirectory()) throw new Error('The Codex sessions directory is missing or is a symbolic link.')
  const byId = new Map()
  let filesScanned = 0
  let unreadableRollouts = 0
  const progress = () => console.error('Rollout files scanned: ' + filesScanned + '. Sessions matched: ' + byId.size + '.')
  progress()
  for (const path of rollouts(sessionRoot)) {
    let raw
    try {
      raw = readFileSync(path, 'utf8')
    } catch (error) {
      if (!['EBUSY', 'EACCES', 'EPERM', 'ENOENT'].includes(error.code)) throw error
      unreadableRollouts++
    }
    if (raw !== undefined) {
      const session = parseRollout(raw, { repo, home, since })
      if (session) {
        const previous = byId.get(session.id)
        if (!previous || previous.end < session.end) byId.set(session.id, session)
      }
    }
    filesScanned++
    if (filesScanned === 1 || filesScanned % 10 === 0) progress()
  }
  if (filesScanned > 1 && filesScanned % 10 !== 0) progress()
  const key = session => session.start + session.id
  const sessions = [...byId.values()].sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0)
  return { sessions, unreadableRollouts }
}

function cell(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/\|/g, '\\|').replace(/[\r\n]+/g, ' ')
}

function table(headings, rows) {
  const row = cells => '| ' + cells.map(cell).join(' | ') + ' |'
  return [row(headings), row(headings.map(() => '---')), ...rows.map(row)].join('\n')
}

function list(values) {
  return values.join(', ') || '—'
}

function renderIndex(report) {
  const { sessions, overall, byModel, byEffort, unreadableRollouts } = report
  const tokenHeaders = ['Input', 'Cached input', 'Output', 'Reasoning output', 'Total']
  const counts = tokens => tokenFields.map(field => tokens?.[field] ?? '—')
  const grouped = (header, groups) => table([header, ...tokenHeaders],
    Object.keys(groups).sort().map(key => [key, ...counts(groups[key])]))
  const summary = table(['Sessions', 'With usage', 'User turns', 'Tool calls', ...tokenHeaders], [[
    overall.sessions, overall.sessionsWithUsage, overall.userTurns, overall.toolCalls, ...counts(overall.tokens),
  ]])
  const sessionTable = table([
    'Session ID', 'Start (UTC)', 'End (UTC)', 'Models', 'Reasoning efforts', 'User turns', 'Tool calls',
    ...tokenHeaders,
  ], sessions.map(s => [
    '[' + s.id + '](' + s.chat + ')', s.start, s.end, list(s.models), list(s.efforts), s.userTurns, s.toolCalls,
    ...counts(s.tokens),
  ]))
  const featureTable = table([
    'Session ID', 'CLI', 'Skills', 'Sub-agents', 'Plugins / MCP tools', 'Web search', 'Malformed records',
  ], sessions.map(s => [
    s.id, list(s.features.cli), list(s.features.skills), list(s.features.subAgents),
    list(s.features.mcpTools), list(s.features.webSearch), s.malformedLines,
  ]))

  return [
    '# CallGuard Codex evidence pack',
    'Generated from local repository-matching Codex rollouts. The chat files reproduce redacted user prompts, assistant messages, tool inputs and short output excerpts in record order. Images and binary content are omitted. Reasoning records show only that reasoning occurred.',
    '## Totals', summary,
    'Usage comes from the last available cumulative counter in each session. Cached input and reasoning output are reported as Codex recorded them. Each model and effort gets the increments observed under the most recent turn context. Increments without that context are unattributed.',
    '## Tokens by model', grouped('Model', byModel),
    '## Tokens by reasoning effort', grouped('Effort', byEffort),
    '## Sessions', sessionTable,
    '## Features observed in the logs', featureTable,
    'Feature detection uses recorded session metadata, review events and tool invocation traces. Tool counts count recorded calls. Unreadable rollout files skipped before repository matching: ' + unreadableRollouts + '.',
  ].join('\n\n') + '\n'
}

function fenced(text) {
  const longest = [...text.matchAll(/`+/g)].reduce((max, match) => Math.max(max, match[0].length), 2)
  const fence = '`'.repeat(longest + 1)
  return fence + '\n' + text + '\n' + fence
}

function renderChat(session) {
  const blocks = ['# Codex session ' + session.id]
  for (const entry of session.entries) {
    const when = entry.at ? ' · ' + entry.at : ''
    if (entry.type === 'message') {
      blocks.push('## ' + (entry.role === 'user' ? 'User' : 'Assistant') + when, fenced(entry.text))
    } else if (entry.type === 'reasoning') {
      blocks.push('## Reasoning recorded' + when)
    } else {
      const title = entry.type === 'tool' ? 'Tool call' : 'Tool output excerpt'
      blocks.push('## ' + title + ' · ' + cell(entry.name ?? 'unknown') + when,
        fenced(entry.type === 'tool' ? entry.command : entry.text))
    }
  }
  return blocks.join('\n\n') + '\n'
}

function writeArtifact(path, data) {
  const temp = path + '.tmp'
  writeFileSync(temp, data, { encoding: 'utf8', flag: 'wx' })
  try {
    renameSync(temp, path)
  } finally {
    if (statIfPresent(temp)) unlinkSync(temp)
  }
}

function writePack(out, collected) {
  const { sessions, unreadableRollouts } = collected
  const report = {
    ...summarizeSessions(sessions),
    unreadableRollouts,
    sessions: sessions.map(session => {
      const summary = { ...session, chat: 'chats/' + session.start.slice(0, 10) + '-' + session.id + '.md' }
      delete summary.entries
      return summary
    }),
  }
  const chats = join(out, 'chats')
  const chatStat = statIfPresent(chats)
  if (chatStat && !chatStat.isDirectory()) throw new Error('The chats path must be a regular directory.')
  if (chatStat) {
    const names = new Set(report.sessions.map(session => session.chat.slice('chats/'.length)))
    if (readdirSync(chats).some(name => !names.has(name))) {
      throw new Error('The chats directory has files outside this export. Choose a fresh --out directory.')
    }
  }
  mkdirSync(chats, { recursive: true })
  for (const [index, session] of sessions.entries()) {
    writeArtifact(join(out, report.sessions[index].chat), renderChat(session))
  }
  writeArtifact(join(out, 'sessions.json'), JSON.stringify(report, null, 2) + '\n')
  writeArtifact(join(out, 'index.md'), renderIndex(report))
}

function main() {
  const { values } = parseArgs({
    options: {
      since: { type: 'string' }, 'codex-home': { type: 'string' }, out: { type: 'string' },
      help: { type: 'boolean' },
    },
  })
  if (values.help) {
    console.log('node scripts/codex-evidence-pack.mjs [--since YYYY-MM-DD] [--codex-home PATH] [--out PATH]')
    return
  }
  if (values.since !== undefined && !Number.isFinite(Date.parse(values.since))) {
    throw new Error('--since requires an ISO date or timestamp.')
  }
  const codexHome = resolve(values['codex-home'] ?? process.env.CODEX_HOME ?? join(home, '.codex'))
  const requestedOut = resolve(values.out ?? resolve(repo, '..', 'callguard-codex-evidence'))
  assertOutsideRepo(repo, requestedOut)
  assertOutsideRepo(codexHome, requestedOut, 'Codex home')
  const out = canonical(requestedOut)
  assertOutsideRepo(canonical(repo), out)
  assertOutsideRepo(canonical(codexHome), out, 'Codex home')
  const collected = collectSessions(join(codexHome, 'sessions'), values.since)
  if (!collected.sessions.length) throw new Error('No matching sessions could be read for the requested repository and date range.')
  writePack(out, collected)
  console.log('Wrote evidence for ' + collected.sessions.length + ' session(s) to ' + out)
  if (collected.unreadableRollouts) console.warn('Skipped ' + collected.unreadableRollouts + ' unreadable rollout file(s).')
}

try {
  main()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
