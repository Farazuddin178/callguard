import { expect, it } from 'vitest'

const script = new URL('../scripts/eval-captions.mjs', import.meta.url)

it('replays fresh rolling caption words once and stops at the diagnostic cutoff', async () => {
  const { captionSegments } = await import(script.href)
  const vtt = [
    'WEBVTT',
    'NOTE ignore this block\n00:00:00.500 --> 00:00:02.000\nIgnored',
    'first-cue\n00:00:01.000 --> 00:00:03.000 align:start\nHello<00:00:02.000><c> there</c>',
    '00:00:03.000 --> 00:00:03.010\nHello there',
    '00:00:03.010 --> 00:00:05.000\nHello there\nPlease<00:00:04.000><c> wait</c>',
    '02:29.000 --> 02:31.000\nPlease wait\nTea<02:29.800><c> &amp; biscuits</c><02:30.100><c> tomorrow</c>',
    '02:31.000 --> 02:32.000\nAfter the cutoff',
  ].join('\r\n\r\n').replaceAll(/(?<!\r)\n/gu, '\r\n')
  expect(captionSegments(vtt)).toEqual([
    { ms: 3000, text: 'Hello there' },
    { ms: 5000, text: 'Please wait' },
    { ms: 150000, text: 'Please wait Tea & biscuits' },
  ])
})

it('omits an untimed cue that crosses the cutoff', async () => {
  const { captionSegments } = await import(script.href)
  expect(captionSegments('WEBVTT\n\n02:29.000 --> 02:31.000\nNo word timestamps')).toEqual([])
})
