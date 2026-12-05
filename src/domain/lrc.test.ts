import { describe, expect, it } from 'vitest'

import { activeTimelineEvents, parseLyricsPreview } from './lrc'

describe('parseLyricsPreview', () => {
  it('keeps each valid timestamp as its own timeline event', () => {
    const preview = parseLyricsPreview('[00:12.34][01:02.003]chorus\n[ar:Artist]\nplain line')

    expect(preview.mode).toBe('mixed')
    expect(preview.events).toEqual([
      { line: 0, milliseconds: 12_340, timeLabel: '00:12.340', text: 'chorus' },
      { line: 0, milliseconds: 62_003, timeLabel: '01:02.003', text: 'chorus' },
    ])
    expect(preview.unmarkedLines).toEqual(['[ar:Artist]', 'plain line'])
  })

  it('does not treat invalid seconds as a valid LRC timestamp', () => {
    const preview = parseLyricsPreview('[01:60]not a valid timestamp')

    expect(preview.mode).toBe('plain')
    expect(preview.events).toEqual([])
    expect(preview.plainLines).toEqual(['[01:60]not a valid timestamp'])
  })

  it('selects the active timestamp group without relying on LRC line order', () => {
    const events = parseLyricsPreview('[00:10.000]ten\n[00:05.000]five\n[00:10.000]十').events

    expect(activeTimelineEvents(events, 4_999)).toEqual([])
    expect(activeTimelineEvents(events, 5_000)).toEqual([events[1]])
    expect(activeTimelineEvents(events, 9_999)).toEqual([events[1]])
    expect(activeTimelineEvents(events, 10_000)).toEqual([events[0], events[2]])
  })

  it('changes current lyrics at the exact fractional timestamp boundary', () => {
    const events = parseLyricsPreview('[00:05.500]before\n[00:05.501]after').events

    expect(activeTimelineEvents(events, 5_500)).toEqual([events[0]])
    expect(activeTimelineEvents(events, 5_501)).toEqual([events[1]])
    expect(activeTimelineEvents(events, Number.NaN)).toEqual([])
  })
})
