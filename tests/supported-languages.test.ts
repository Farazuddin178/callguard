import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

const root = fileURLToPath(new URL('../', import.meta.url))
const targets = [
  'src',
  'public',
  'data',
  'android/app/src',
  'android/app/build.gradle.kts',
  'android/scripts',
  'scripts/android-strings.ts',
  'scripts/build-android-detect.mjs',
  'scripts/eval-audio.mjs',
  'tests/fixtures',
  'training',
  'index.html',
  'package.json',
  'package-lock.json',
  'vite.android.config.ts',
  'vite.config.ts',
]
const ignoredDirectories = new Set(['training/__pycache__'])
const removedName = /(?:\btelugu\b|\bvalues-te\b|(?:^|[/_-])te(?:$|[./_-]))/iu
const removedContent = /[\u0C00-\u0C7F]|\btelugu\b|\bvalues-te\b|\bte-[a-z]{2,4}\b|["'`]te["'`]|\blang\s*=\s*te\b|\bte\s*:|\b(?:en|hi)\|te\b|\bte\|(?:en|hi)\b/giu
const removedEscape = /\\u(?:0c[0-7][\da-f]|\{0?c[0-7][\da-f]\})/iu
const textFile = /\.(?:css|html|js|jsonl?|kts?|mjs|ps1|py|svg|tsx?|xml)$/iu

function checkTree(path: string, failures: string[]): void {
  for (const entry of readdirSync(join(root, path), { withFileTypes: true })) {
    const relativePath = path + '/' + entry.name
    if (removedName.test(relativePath)) failures.push(relativePath)
    if (entry.isDirectory() && !ignoredDirectories.has(relativePath)) {
      checkTree(relativePath, failures)
    } else if (entry.isFile()) {
      // The frozen multilingual tokenizer vocabulary is a verified model asset.
      if (relativePath === 'public/scam-model/tokenizer.json') continue
      checkFile(relativePath, failures)
    }
  }
}

function checkFile(path: string, failures: string[]): void {
  if (!textFile.test(path)) return
  const contents = readFileSync(join(root, path), 'utf8')
  const match = [...contents.matchAll(removedContent)].find(match =>
    // The model contains a TF-IDF character n-gram with this spelling.
    !(path === 'src/detect/model-weights.json' && match[0] === '"te"'
      && /^:\d+[,}]/u.test(contents.slice(match.index + match[0].length))))
  // ES2017 output expands general Unicode letter and mark classes into escaped ranges.
  const escaped = path === 'android/app/src/main/assets/detect.js' ? null : removedEscape.exec(contents)
  const hit = match ?? escaped
  if (hit) failures.push(path + ' (' + hit[0] + ')')
}

it('ships only supported language resources and data', () => {
  const failures: string[] = []
  for (const path of targets) {
    if (textFile.test(path)) checkFile(path, failures)
    else checkTree(path, failures)
  }
  expect(failures).toEqual([])
}, 30_000)
