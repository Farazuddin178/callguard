import { afterEach, expect, it, vi } from 'vitest'
import { loadSettings } from '../src/settings'

afterEach(() => vi.unstubAllGlobals())

it.each(['te', 'invalid'])('migrates a stored %s locale to English and keeps other preferences', language => {
  const key = 'callguard.settings'
  const settings = { language, modelSize: 'small', familyAlert: true, familyNumber: '+910000000001', cloudAI: true }
  const localStorage = {
    getItem: vi.fn().mockReturnValue(JSON.stringify(settings)),
    setItem: vi.fn(),
  }
  vi.stubGlobal('window', { localStorage })

  const expected = { ...settings, language: 'en' }
  expect(loadSettings()).toEqual(expected)
  expect(localStorage.setItem).toHaveBeenCalledExactlyOnceWith(key, JSON.stringify(expected))
})

it('keeps a supported locale and defaults legacy settings to cloud AI off without rewriting preferences', () => {
  const settings = { language: 'hi', modelSize: 'base', familyAlert: false, familyNumber: '' }
  const localStorage = { getItem: () => JSON.stringify(settings), setItem: vi.fn() }
  vi.stubGlobal('window', { localStorage })

  expect(loadSettings()).toEqual({ ...settings, cloudAI: false })
  expect(localStorage.setItem).not.toHaveBeenCalled()
})
