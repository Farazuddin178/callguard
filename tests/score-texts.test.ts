import { mkdtemp, readFile, rm, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

it('scores the three-row reviewer fixture locally with the staged WASM model', async () => {
  const tool = new URL('../scripts/score-texts.mjs', import.meta.url)
  const { scoreTexts } = await import(tool.href)
  const folder = await mkdtemp(join(tmpdir(), 'callguard-score-texts-'))
  const output = join(folder, 'scores.json')
  try {
    await scoreTexts(fileURLToPath(new URL('./fixtures/score-texts.jsonl', import.meta.url)), output)
    const rows = JSON.parse(await readFile(output, 'utf8'))
    expect(rows.map((row: { id: string }) => row.id)).toEqual(['fixture-en', 'fixture-hi', 'fixture-neutral'])
    expect(rows[0]).toMatchObject({ ruleIds: ['sensitive-information-request'], ruleScore: 75, level: 'scam-likely' })
    expect(rows[1].ruleIds).toContain('digital-arrest')
    expect(rows[2]).toMatchObject({ ruleIds: [], ruleScore: 0 })
    for (const row of rows) {
      expect(row.modelProbability).toBeGreaterThan(0)
      expect(row.modelProbability).toBeLessThan(1)
      expect(row.categories).toHaveLength(19)
      expect(row).not.toHaveProperty('text')
    }
  } finally {
    await rm(output, { force: true })
    await rmdir(folder)
  }
}, 30000)
