import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

function androidSource(file: string) {
  return readFileSync(new URL(`../android/app/src/main/java/org/callguard/android/${file}.kt`, import.meta.url), 'utf8')
}

it('places the compact microphone label and Stop before the scrolling details', () => {
  const compact = androidSource('CallOverlay').split('private fun compact')[1]?.split('private fun LinearLayout.modelStatus')[0] ?? ''
  expect(compact).toMatch(/panel\.microphonePill[\s\S]*panel\.overlayButton\(R\.string\.stop[\s\S]*ScrollView/u)
  expect(compact).toContain('details.addView(liveWords)')
  expect(compact).toContain('details.modelStatus')
})

it('restarts bundled practice on an engine switch and ignores stale player callbacks', () => {
  const service = androidSource('CallGuardAccessibilityService')
  expect(service).toMatch(/private fun startNextEngine[\s\S]*?resetCapture\(current\)[\s\S]*?remaining\.removeFirstOrNull/u)
  expect(service).toMatch(/private fun resetCapture[^}]+if \(current\.playbackStartedAt == null\) resetPlayback\(current\)/u)
  expect(service).toMatch(/private fun resetPlayback[^}]+practiceFinishAt = null[^}]+current\.sample\?\.release\(\)[^}]+current\.sampleStarted = false/u)
  expect(service).toMatch(/setOnCompletionListener\s*\{[^}]*session === current && current\.sample === it/u)
})

it('releases capture on a phone-state boundary and updates silence from raw PCM', () => {
  const service = androidSource('CallGuardAccessibilityService')
  const capture = androidSource('VoiceCapture')
  expect(service).toMatch(/state\.phoneState\(subscription, next\)\)\s*\{\s*releaseCapture\(PracticeFailure\.INTERRUPTED\)/u)
  expect(service).toMatch(/capture\?\.lastActivityAt\(\)[\s\S]*?state\.soundActivity\(activityAt\)[\s\S]*?state\.checkSilence/u)
  expect(capture).toMatch(/activity\.receive\(pcm\.samples, count, chunkAt\)[\s\S]*?limitPcm/u)
  expect(capture).toMatch(/speech\.clear\(\)\s*activity\.clear\(\)/u)
})
