import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-expect-error The standalone Node script is an untyped ES module.
import { assertOutsideRepo, parseRollout, redact, summarizeSessions } from '../scripts/lib/codex-evidence.mjs'

const rollout = readFileSync(new URL('./fixtures/codex-rollout.jsonl', import.meta.url), 'utf8')
const repo = String.raw`c:\users\example\callguard`
const home = String.raw`C:\Users\Example`

function withResponse(payload: object) {
  return rollout + '\n' + JSON.stringify({
    timestamp: '2026-11-29T09:00:17Z', type: 'response_item', payload,
  })
}

describe('Codex rollout evidence', () => {
  it('matches the repository cwd across case and Windows separators', () => {
    expect(parseRollout(rollout, { repo: 'c:/USERS/EXAMPLE/CallGuard', home })).toMatchObject({
      id: '019abcde-1234-7890-abcd-0123456789ab',
      start: '2026-11-29T09:00:00.000Z',
      end: '2026-11-29T09:00:14.000Z',
    })
    expect(parseRollout(rollout, { repo: repo + '-elsewhere', home })).toBeNull()
    expect(parseRollout(rollout, { repo: repo + '/scripts', home })).toBeNull()
  })

  it('includes a complete session when its end is on or after the requested date', () => {
    const session = parseRollout(rollout, { repo, home, since: '2026-11-29T09:00:10.000Z' })
    expect(session).toMatchObject({ userTurns: 2, features: { cli: ['codex exec'] } })
    expect(parseRollout(rollout, { repo, home, since: '2026-11-30' })).toBeNull()
  })

  it('takes the last available cumulative usage and keeps each model and reasoning effort', () => {
    expect(parseRollout(rollout, { repo, home })).toMatchObject({
      malformedLines: 1,
      models: ['gpt-test-one', 'gpt-test-two'],
      efforts: ['high', 'medium'],
      tokens: {
        input_tokens: 160,
        cached_input_tokens: 44,
        output_tokens: 50,
        reasoning_output_tokens: 16,
        total_tokens: 210,
      },
    })
  })

  it('attributes cumulative increments across models and reasoning efforts without double-counting', () => {
    const session = parseRollout(rollout, { repo, home })
    expect(summarizeSessions([session])).toMatchObject({
      overall: { tokens: { total_tokens: 210 } },
      byModel: {
        'gpt-test-one': { total_tokens: 130 },
        'gpt-test-two': { total_tokens: 80 },
      },
      byEffort: {
        high: { total_tokens: 130 },
        medium: { total_tokens: 80 },
      },
    })
  })

  it('preserves message and tool order, counts each prompt once, and limits tool outputs', () => {
    const session = parseRollout(rollout, { repo, home })
    expect(session).toMatchObject({ userTurns: 2, toolCalls: 2 })
    const entries = JSON.stringify(session.entries)

    const orderedItems = [
      'First request', 'exec_command', 'Listed files', 'First answer', 'Second request', 'apply_patch', 'Second answer',
    ]
    let previousIndex = -1
    for (const item of orderedItems) {
      const index = entries.indexOf(item, previousIndex + 1)
      expect(index, item).toBeGreaterThan(previousIndex)
      previousIndex = index
    }
    expect(entries.match(/First request/g)).toHaveLength(1)
    expect(entries).toContain('Get-ChildItem')
    expect(entries).toContain('Begin Patch')
    expect(entries).toContain('Output line two.')
    expect(entries).not.toContain('Tail that must not appear.')
    expect(entries).not.toContain('nobody@example.invalid')
    expect(entries).not.toMatch(/Users.*Example/)
  })

  it('recognizes features from invocation traces without treating a grep query as a resume', () => {
    const more = [
      { type: 'response_item', payload: { type: 'function_call', namespace: 'collaboration', name: 'spawn_agent' } },
      { type: 'response_item', payload: { type: 'custom_tool_call', name: 'exec',
        input: 'await tools.web__run({}); await tools.mcp__example__search({}); await tools.exec_command({cmd: "Get-Content .agents/skills/callguard-rule/SKILL.md"})' } },
      { type: 'response_item', payload: { type: 'function_call', name: 'exec_command',
        arguments: JSON.stringify({ cmd: "rg 'codex exec resume'" }) } },
      { type: 'event_msg', payload: { type: 'item_completed', item: { type: 'EnteredReviewMode' } } },
    ].map(record => JSON.stringify({ timestamp: '2026-11-29T09:00:15Z', ...record }))
    const withFeatures = rollout + '\n' + more.join('\n')
    expect(parseRollout(withFeatures, { repo, home }).features).toEqual({
      cli: ['codex exec', 'codex review'],
      skills: ['callguard-rule'],
      subAgents: ['collaboration/spawn_agent'],
      mcpTools: ['mcp__example__search'],
      webSearch: ['web__run'],
    })
    const resume = JSON.stringify({
      timestamp: '2026-11-29T09:00:16Z', type: 'response_item',
      payload: { type: 'function_call', name: 'exec_command', arguments: '{"cmd":"codex exec resume --last"}' },
    })
    expect(parseRollout(withFeatures + '\n' + resume, { repo, home }).features.cli).toContain('codex exec resume')
  })

  it.each(['image block', 'inline data URL'])('omits a 3 MB base64 run from a tool output %s in under two seconds', format => {
    const data = 'data:image/png;base64,' + 'A0+/'.repeat(750_000)
    const output = format === 'image block'
      ? [
          { type: 'input_text', text: 'Image view complete.\nMetadata line 2.\nMetadata line 3.\nMetadata line 4.' },
          { type: 'input_image', image_url: data },
        ]
      : 'Screenshot: ' + data + '\nImage view complete.'
    const input = withResponse({ type: 'custom_tool_call_output', output })
    const started = performance.now()
    const session = parseRollout(input, { repo, home })
    expect(performance.now() - started).toBeLessThan(2000)
    const preview = session.entries.at(-1).text
    expect(preview).toContain('[image omitted, 2198 KB]')
    expect(preview).toContain('Image view complete.')
    if (format === 'image block') expect(preview).toContain('Metadata line 4.\n[image omitted, 2198 KB]')
    expect(session.entries.at(-1).text).not.toMatch(/base64|A0\+\/A0\+\//)
  })

  it('clips overlong outputs and messages while keeping later excerpt lines', () => {
    const output = parseRollout(withResponse({
      type: 'function_call_output', output: 'Regular output. '.repeat(100) + '\nContinued.',
    }), { repo, home }).entries.at(-1)
    expect(output.text.length).toBeLessThan(340)
    expect(output.text).toContain('[truncated]\nContinued.')

    const message = parseRollout(withResponse({
      type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Regular output. '.repeat(2000) }],
    }), { repo, home }).entries.at(-1)
    expect(message.text.length).toBeLessThan(20_020)
    expect(message.text).toContain('[truncated]')
  })

  it('omits opaque reasoning and records only its occurrence', () => {
    const input = withResponse({
      type: 'reasoning', encrypted_content: 'opaque-reasoning-blob',
      summary: [{ type: 'summary_text', text: 'reasoning summary to omit' }],
    })
    const session = parseRollout(input, { repo, home })
    expect(session.entries.at(-1)).toEqual({ at: '2026-11-29T09:00:17.000Z', type: 'reasoning' })

    const tool = parseRollout(withResponse({
      type: 'function_call', name: 'inspect',
      arguments: JSON.stringify({ item: { type: 'reasoning', summary: 'opaque reasoning' }, encrypted_content: 'opaque blob' }),
    }), { repo, home }).entries.at(-1)
    expect(tool.command).toContain('[reasoning recorded]')
    expect(tool.command).not.toContain('opaque')
  })
})

describe('evidence redaction', () => {
  it.each([
    'nobody@example.invalid',
    '0987654321',
    '+91 09876 54321',
    '0123456789012345',
    'ghp_syntheticTokenXYZ0123456789',
    'gho_syntheticTokenXYZ0123456789',
    'github_pat_syntheticTokenXYZ0123456789',
    'sk-testSyntheticTokenXYZ0123456789',
    'synthetic-bearer.value_0',
    'eyJhbGciOiJIUzI1NiJ9.eyJ0ZXN0Ijp0cnVlfQ.syntheticSignature',
  ])('removes %s from text', secret => {
    const input = secret === 'synthetic-bearer.value_0' ? 'Bearer ' + secret : secret
    expect(redact('before ' + input + ' after', home)).not.toContain(secret)
    expect(redact('before ' + input + ' after', home)).toMatch(/^before .+ after$/)
  })

  it.each([
    'user@example.invalid',
    'user@example\\.invalid',
    'user@example\\\\.invalid',
    'user@example[.]invalid',
    'user\\@example.invalid',
    'first\\.last\\@team[.]example\\.invalid',
  ])('redacts %s inside an author field', email => {
    expect(redact('author=Name <' + email + '>', home)).toBe('author=Name <[redacted-email]>')
  })

  it.each(['\\@', '\\.', '[.]'])('omits an email split at %s by the tool output limit', separator => {
    const before = separator === '\\@' ? 'user' : 'user@example'
    const after = separator === '\\@' ? 'example.invalid' : 'invalid'
    const output = ' '.repeat(300 - before.length) + before + separator + after
    const entry = parseRollout(withResponse({ type: 'function_call_output', output }), { repo, home }).entries.at(-1)
    expect(entry.text.trim()).toBe('[truncated]')
  })

  it('redacts authorization values in HTTP headers and JSON', () => {
    const input = [
      'Authorization: Basic dGVzdDpzZWNyZXQ=',
      '{"authorization":"opaque-value"}',
      "@{'authorization' = 'opaque-powershell-value'}",
      String.raw`{\"authorization\":\"opaque-escaped-value\"}`,
    ].join('\n')
    const redacted = redact(input, home)
    expect(redacted).not.toContain('dGVzdDpzZWNyZXQ=')
    expect(redacted).not.toContain('opaque-')
  })

  it('replaces the home directory in either Windows path spelling', () => {
    const source = String.raw`C:\Users\Example\CallGuard c:/users/example/CallGuard`
    const redacted = redact(source, home)
    expect(redacted.match(/~/g)).toHaveLength(2)
    expect(redacted).not.toMatch(/users/i)
    expect(redacted.match(/CallGuard/g)).toHaveLength(2)
  })

  it('caps a one-million-character run with no @ in under one second', () => {
    const source = 'aZ0123+/='.repeat(111_112).slice(0, 1_000_000)
    const started = performance.now()
    const redacted = redact(source, home)
    expect(performance.now() - started).toBeLessThan(1000)
    expect(redacted.trim()).toBe('[truncated]')
  })

  it('masks complete long token and digit runs within an excerpt', () => {
    const data = 'aB0'.repeat(100)
    expect(redact('Bearer ' + data, home)).toBe('Bearer [redacted]')
    expect(redact('sk-' + data, home)).toBe('[redacted-token]')
    expect(redact(data + '.' + data + '.' + data, home)).toBe('[redacted-token]')
    expect(redact('1'.repeat(200), home)).toBe('[redacted-phone]')
  })
})

describe('evidence output path validation', () => {
  it('rejects the repository and directories within it', () => {
    expect(() => assertOutsideRepo(repo, repo)).toThrow()
    expect(() => assertOutsideRepo(repo, 'C:/Users/Example/CallGuard/chats')).toThrow()
    expect(() => assertOutsideRepo(repo, 'C:/Users/Example/elsewhere/../CallGuard/chats')).toThrow()
  })

  it('accepts a sibling even when its directory name starts with the repository name', () => {
    expect(() => assertOutsideRepo(repo, repo + '-codex-evidence')).not.toThrow()
  })
})
