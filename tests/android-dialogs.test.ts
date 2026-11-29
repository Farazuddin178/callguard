import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

it('creates both Android setup dialogs with the Activity and localized text', () => {
  const file = new URL('../android/app/src/main/java/org/callguard/android/MainActivity.kt', import.meta.url)
  const source = readFileSync(file, 'utf8')
  const builders = [...source.matchAll(/AlertDialog\s*\.\s*Builder\s*\(\s*([^)]*)\)/gu)]
  expect(builders.map(([, context]) => context?.trim())).toEqual(['this@MainActivity', 'this@MainActivity'])
  expect(source).not.toMatch(/\.set(?:Title|PositiveButton|NegativeButton)\s*\(\s*R\.string\./u)
})
