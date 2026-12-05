import { describe, expect, it } from 'vitest'

import {
  defaultAudioTrimRequest,
  formatAudioTime,
  parseAudioTime,
  validateAudioTrim,
} from './audio-trim'

describe('audio trim', () => {
  it('formats and parses the visible mm:ss time representation', () => {
    expect(formatAudioTime(0)).toBe('00:00')
    expect(formatAudioTime(65.9)).toBe('01:05')
    expect(formatAudioTime(7_265)).toBe('121:05')
    expect(parseAudioTime('01:05')).toBe(65)
    expect(parseAudioTime('121:05')).toBe(7_265)
    expect(parseAudioTime('01:60')).toBeNull()
    expect(parseAudioTime('-00:01')).toBeNull()
  })

  it('treats disabled and zero-length requests as a full export', () => {
    expect(validateAudioTrim(defaultAudioTrimRequest(), 120)).toEqual({})
    expect(
      validateAudioTrim({ enabled: true, startTime: '00:30', endTime: '00:30' }, 120),
    ).toEqual({})
  })

  it('normalizes a valid non-empty interval', () => {
    expect(
      validateAudioTrim({ enabled: true, startTime: '00:15', endTime: '01:20' }, 90),
    ).toEqual({
      range: { startSeconds: 15, endSeconds: 80, durationSeconds: 65 },
    })
  })

  it('keeps the exact source endpoint when an enabled default range uses it', () => {
    expect(
      validateAudioTrim(
        {
          enabled: true,
          startTime: '00:00',
          endTime: '02:05',
          endAtSourceEnd: true,
        },
        125.9,
      ),
    ).toEqual({
      range: { startSeconds: 0, endSeconds: 125.9, durationSeconds: 125.9 },
    })
  })

  it('treats equal visible boundaries as a full export when the source end has fractions', () => {
    expect(
      validateAudioTrim(
        {
          enabled: true,
          startTime: '02:05',
          endTime: '02:05',
          endAtSourceEnd: true,
        },
        125.9,
      ),
    ).toEqual({})
  })

  it('rejects unavailable, malformed, out-of-bounds, and reversed intervals', () => {
    expect(
      validateAudioTrim({ enabled: true, startTime: '00:00', endTime: '00:10' }, undefined),
    ).toMatchObject({ error: expect.stringContaining('总时长') })
    expect(
      validateAudioTrim({ enabled: true, startTime: 'oops', endTime: '00:10' }, 20),
    ).toMatchObject({ error: expect.stringContaining('开始时间') })
    expect(
      validateAudioTrim({ enabled: true, startTime: '00:21', endTime: '00:21' }, 20),
    ).toMatchObject({ error: expect.stringContaining('开始时间不能超过') })
    expect(
      validateAudioTrim({ enabled: true, startTime: '00:15', endTime: '00:10' }, 20),
    ).toMatchObject({ error: expect.stringContaining('不能早于') })
  })
})
