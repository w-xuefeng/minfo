import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'

import AudioTrimPanel from './AudioTrimPanel.vue'
import type { LyricsSlot } from '@/domain/model'

const file = new File(['audio'], 'track.mp3', { type: 'audio/mpeg' })

const lyricsSlot = (language: string, text: string): LyricsSlot => ({
  id: language,
  language,
  descriptor: '',
  representation: 'synchronised',
  text,
})

describe('AudioTrimPanel', () => {
  const createObjectUrl = vi.fn(() => 'blob:minfo-preview')
  const revokeObjectUrl = vi.fn()

  afterEach(() => {
    vi.restoreAllMocks()
    createObjectUrl.mockClear()
    revokeObjectUrl.mockClear()
  })

  it('initializes a full-duration trim when the switch is enabled', async () => {
    vi.spyOn(URL, 'createObjectURL').mockImplementation(createObjectUrl)
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revokeObjectUrl)
    const wrapper = mount(AudioTrimPanel, {
      props: { file, covers: [], lyricsSlots: [], duration: 125, trim: undefined },
    })

    expect(wrapper.text()).toContain('00:00')
    expect(wrapper.text()).toContain('02:05')
    await wrapper.get('.audio-trim-toggle input').setValue(true)

    expect(wrapper.emitted('update-trim')).toEqual([
      [{ enabled: true, startTime: '00:00', endTime: '02:05', endAtSourceEnd: true }],
    ])
    wrapper.unmount()
    expect(revokeObjectUrl).toHaveBeenCalledWith('blob:minfo-preview')
  })

  it('uses the current preview position for an enabled trim boundary', async () => {
    vi.spyOn(URL, 'createObjectURL').mockImplementation(createObjectUrl)
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revokeObjectUrl)
    const wrapper = mount(AudioTrimPanel, {
      props: {
        file,
        covers: [],
        lyricsSlots: [],
        duration: 125,
        trim: { enabled: true, startTime: '00:00', endTime: '02:05' },
      },
    })
    const audio = wrapper.get('audio').element
    audio.currentTime = 42
    await wrapper.get('audio').trigger('timeupdate')
    await wrapper.get('[aria-label="将当前播放时间设为截取开始时间"]').trigger('click')

    expect(wrapper.emitted('update-trim')).toEqual([
      [{ enabled: true, startTime: '00:42', endTime: '02:05' }],
    ])
    wrapper.unmount()
  })

  it('keeps fractional source duration when enabling the default range', async () => {
    vi.spyOn(URL, 'createObjectURL').mockImplementation(createObjectUrl)
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revokeObjectUrl)
    const wrapper = mount(AudioTrimPanel, {
      props: { file, covers: [], lyricsSlots: [], duration: 125.9, trim: undefined },
    })

    await wrapper.get('.audio-trim-toggle input').setValue(true)

    expect(wrapper.emitted('update-trim')).toEqual([
      [{ enabled: true, startTime: '00:00', endTime: '02:05', endAtSourceEnd: true }],
    ])
    wrapper.unmount()
  })

  it('turns an edited end time into an explicit whole-second value', async () => {
    vi.spyOn(URL, 'createObjectURL').mockImplementation(createObjectUrl)
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revokeObjectUrl)
    const wrapper = mount(AudioTrimPanel, {
      props: {
        file,
        covers: [],
        lyricsSlots: [],
        duration: 125.9,
        trim: { enabled: true, startTime: '00:00', endTime: '02:05', endAtSourceEnd: true },
      },
    })

    await wrapper.findAll('.audio-trim-fields input')[1]!.setValue('01:40')

    expect(wrapper.emitted('update-trim')).toEqual([
      [{ enabled: true, startTime: '00:00', endTime: '01:40', endAtSourceEnd: false }],
    ])
    wrapper.unmount()
  })

  it('gives every same-page player its own accessible control IDs', () => {
    vi.spyOn(URL, 'createObjectURL').mockImplementation(createObjectUrl)
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revokeObjectUrl)
    const trim = { enabled: true, startTime: '00:00', endTime: '02:05' }
    const wrapper = mount(
      defineComponent({
        setup: () => () =>
          h('div', [
            h(AudioTrimPanel, { file, covers: [], lyricsSlots: [], duration: 125, trim }),
            h(AudioTrimPanel, { file, covers: [], lyricsSlots: [], duration: 125, trim }),
          ]),
      }),
    )

    const headingIds = wrapper
      .findAll('.audio-trim-panel h2')
      .map((node) => node.attributes('id'))
    const progressIds = wrapper.findAll('.audio-progress').map((node) => node.attributes('id'))

    expect(new Set(headingIds).size).toBe(2)
    expect(new Set(progressIds).size).toBe(2)
    expect(
      wrapper
        .findAll('.audio-trim-fields input')
        .every((node) => node.attributes('inputmode') === 'text'),
    ).toBe(true)
    wrapper.unmount()
  })

  it('keeps current lyrics in sync with both playback and scrubbed progress', async () => {
    vi.spyOn(URL, 'createObjectURL').mockImplementation(createObjectUrl)
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revokeObjectUrl)
    const wrapper = mount(AudioTrimPanel, {
      props: {
        file,
        covers: [],
        lyricsSlots: [
          lyricsSlot('eng', '[00:05]one\n[00:10]two'),
          lyricsSlot('zho', '[00:05]一\n[00:08]二'),
        ],
        duration: 125,
      },
    })

    expect(wrapper.find('.audio-current-lyrics').exists()).toBe(false)

    const audio = wrapper.get('audio').element
    audio.currentTime = 5
    await wrapper.get('audio').trigger('timeupdate')

    expect(wrapper.findAll('.audio-current-lyric').map((line) => line.text())).toEqual([
      'one',
      '一',
    ])
    expect(wrapper.find('.audio-current-lyrics').attributes('aria-live')).toBeUndefined()

    await wrapper.get('.audio-progress').setValue(8)

    expect(audio.currentTime).toBe(8)
    expect(wrapper.findAll('.audio-current-lyric').map((line) => line.text())).toEqual([
      'one',
      '二',
    ])
    wrapper.unmount()
  })

  it('does not display untimed lyrics in the playback timeline', async () => {
    vi.spyOn(URL, 'createObjectURL').mockImplementation(createObjectUrl)
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revokeObjectUrl)
    const wrapper = mount(AudioTrimPanel, {
      props: {
        file,
        covers: [],
        lyricsSlots: [lyricsSlot('eng', 'plain lyrics')],
        duration: 125,
      },
    })

    const audio = wrapper.get('audio').element
    audio.currentTime = 42
    await wrapper.get('audio').trigger('timeupdate')

    expect(wrapper.find('.audio-current-lyrics').exists()).toBe(false)
    wrapper.unmount()
  })

  it('does not display a fractional-timestamp lyric before its playback time', async () => {
    vi.spyOn(URL, 'createObjectURL').mockImplementation(createObjectUrl)
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revokeObjectUrl)
    const wrapper = mount(AudioTrimPanel, {
      props: {
        file,
        covers: [],
        lyricsSlots: [lyricsSlot('eng', '[00:05.501]after')],
        duration: 125,
      },
    })
    const audio = wrapper.get('audio').element

    audio.currentTime = 5.5006
    await wrapper.get('audio').trigger('timeupdate')
    expect(wrapper.find('.audio-current-lyrics').exists()).toBe(false)

    audio.currentTime = 5.501
    await wrapper.get('audio').trigger('timeupdate')
    expect(wrapper.find('.audio-current-lyric').text()).toBe('after')
    wrapper.unmount()
  })
})
