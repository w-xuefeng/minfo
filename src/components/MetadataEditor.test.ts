import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import MetadataEditor from './MetadataEditor.vue'
import { formCapabilitiesForOutput } from '@/domain/editable-form-capabilities'
import { emptyDraft, type MetadataDraft, type QueueItem } from '@/domain/model'
import type { FieldValidation } from '@/domain/metadata-validation'

const queueItem = (draft: MetadataDraft = emptyDraft()): QueueItem => ({
  id: 'item-1',
  file: new File(['audio'], 'source.mp3', { type: 'audio/mpeg', lastModified: 1 }),
  identity: { name: 'source.mp3', size: 5, lastModified: 1 },
  status: 'ready',
  draft,
  originalDraft: draft,
  nativeTags: [],
  warnings: [],
  readNotices: [],
  draftRevision: 1,
  createdAt: 1,
})

const mountEditor = (draft = emptyDraft(), errors: readonly FieldValidation[] = []) =>
  mount(MetadataEditor, {
    props: {
      item: queueItem(draft),
      errors,
      capabilities: formCapabilitiesForOutput('mp3'),
    },
    global: {
      stubs: {
        CoverManager: true,
        LyricsSlotManager: true,
      },
    },
  })

describe('MetadataEditor', () => {
  it('keeps track and disc controls in a default-collapsed native disclosure', async () => {
    const wrapper = mountEditor()
    const trackDetails = wrapper.get('details.track-details')
    const summary = trackDetails.get('summary')

    expect(trackDetails.attributes('open')).toBeUndefined()
    expect((trackDetails.element as HTMLDetailsElement).open).toBe(false)
    expect(summary.text()).toContain('编排信息')
    expect(summary.text()).toContain('曲目与碟片')

    await summary.trigger('click')
    expect((trackDetails.element as HTMLDetailsElement).open).toBe(true)

    await summary.trigger('click')
    expect((trackDetails.element as HTMLDetailsElement).open).toBe(false)
  })

  it('retains the numbered controls and validation messages inside the disclosure', () => {
    const draft = {
      ...emptyDraft(),
      trackNo: '4',
      trackTotal: '3',
      discNo: '2',
      discTotal: '1',
    }
    const wrapper = mountEditor(draft, [
      { field: 'trackNo', message: '曲目编号不能大于总数。' },
      { field: 'discNo', message: '碟片编号不能大于总数。' },
    ])
    const trackDetails = wrapper.get('details.track-details')
    const inputs = trackDetails.findAll('input')

    expect(inputs.map((input) => input.element.value)).toEqual(['4', '3', '2', '1'])
    expect(inputs[0]?.attributes('aria-invalid')).toBe('true')
    expect(inputs[2]?.attributes('aria-invalid')).toBe('true')
    expect(trackDetails.text()).toContain('曲目编号不能大于总数。')
    expect(trackDetails.text()).toContain('碟片编号不能大于总数。')
  })
})
