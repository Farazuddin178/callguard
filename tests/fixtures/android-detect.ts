import { readFileSync } from 'node:fs'
import type { ExplanationLanguage } from '../../src/i18n'

type ScoringFixture = { id: string; text: string; lang: ExplanationLanguage }

const heldOut = ['test', 'stage10-probe', 'stage10-followup', 'stage10-second'].flatMap(set =>
  readFileSync(new URL(`../../data/${set}.jsonl`, import.meta.url), 'utf8')
    .trim().split(/\r?\n/u).map(line => JSON.parse(line) as ScoringFixture))

export const androidScoringFixtures: ScoringFixture[] = [
  ...heldOut,
  { id: 'empty', text: '', lang: 'en' },
  { id: 'careful', text: 'This is the police calling.', lang: 'en' },
  { id: 'quoted', text: 'Read your "OTP", please.\n\\ Don’t tell anyone.', lang: 'hi' },
  { id: 'explanation', text: 'You are under digital arrest.', lang: 'te' },
]
