<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import {
  IconClock,
  IconMusic,
  IconPlayerPause,
  IconPlayerPlay,
  IconPlayerTrackNext,
} from '@tabler/icons-vue'

import {
  defaultAudioTrimRequest,
  formatAudioTime,
  validateAudioTrim,
  type AudioTrimRequest,
} from '@/domain/audio-trim'
import { activeTimelineEvents, parseLyricsPreview } from '@/domain/lrc'
import {
  activateAudioPlayer,
  deactivateAudioPlayer,
  stopAudioPlayer,
} from '@/application/audio-player-coordinator'
import type { CoverArtwork, LyricsSlot } from '@/domain/model'

const props = defineProps<{
  file: File
  covers: readonly CoverArtwork[]
  lyricsSlots: readonly LyricsSlot[]
  duration?: number | undefined
  trim?: AudioTrimRequest | undefined
  disabled?: boolean
}>()

const emit = defineEmits<{
  'update-trim': [trim: AudioTrimRequest]
}>()

const audio = ref<HTMLAudioElement | null>(null)
const sourceUrl = ref('')
const currentTime = ref(0)
const isPlaying = ref(false)
const playbackError = ref('')
const idPrefix = useId()
const headingId = `${idPrefix}-audio-trim-heading`
const progressId = `${idPrefix}-audio-playback-progress`
const startHelpId = `${idPrefix}-trim-start-help`
const endHelpId = `${idPrefix}-trim-end-help`

const usableDuration = computed(() =>
  props.duration !== undefined && Number.isFinite(props.duration) && props.duration >= 0
    ? props.duration
    : undefined,
)
const hasUsableDuration = computed(() => usableDuration.value !== undefined)
const trim = computed(() => props.trim ?? defaultAudioTrimRequest())
const trimValidation = computed(() => validateAudioTrim(trim.value, usableDuration.value))
const cover = computed(
  () => props.covers.find((candidate) => candidate.kind === 'front') ?? props.covers[0],
)
const lyricTimelines = computed(() =>
  props.lyricsSlots.map((slot) => ({
    language: slot.language,
    events: parseLyricsPreview(slot.text).events,
  })),
)
const activeLyrics = computed(() => {
  const playbackMilliseconds = Math.floor(Math.max(0, currentTime.value) * 1_000)
  return lyricTimelines.value.flatMap(({ language, events }) =>
    activeTimelineEvents(events, playbackMilliseconds).flatMap((event) => {
      const text = event.text.trim()
      return text ? [{ language, text }] : []
    }),
  )
})
const startTimeError = computed(() => {
  const error = trimValidation.value.error
  return error?.includes('开始时间') ? error : ''
})
const endTimeError = computed(() => {
  const error = trimValidation.value.error
  return error && !startTimeError.value ? error : ''
})
const trimStatus = computed(() => {
  if (!trim.value.enabled || trimValidation.value.error) return ''
  const range = trimValidation.value.range
  return range
    ? `将截取 ${formatAudioTime(range.durationSeconds)} 音频；导出时会重新编码。`
    : '起止时间相同，将导出完整音频。'
})

const revokeSourceUrl = (): void => {
  if (!sourceUrl.value) return
  URL.revokeObjectURL(sourceUrl.value)
  sourceUrl.value = ''
}

const resetPreview = (): void => {
  stopAudioPlayer(audio.value)
  isPlaying.value = false
  currentTime.value = 0
  playbackError.value = ''
}

watch(
  () => props.file,
  () => {
    resetPreview()
    revokeSourceUrl()
    if (typeof URL.createObjectURL !== 'function') {
      playbackError.value = '当前浏览器无法为本地音频创建试听地址。'
      return
    }
    sourceUrl.value = URL.createObjectURL(props.file)
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  resetPreview()
  revokeSourceUrl()
})

const updateTrim = (patch: Partial<AudioTrimRequest>): void => {
  emit('update-trim', { ...trim.value, ...patch })
}

const toggleTrim = (event: Event): void => {
  const enabled = (event.target as HTMLInputElement).checked
  if (!enabled) {
    updateTrim({ enabled: false })
    return
  }
  const duration = usableDuration.value
  if (duration === undefined) return
  updateTrim({
    enabled: true,
    startTime: '00:00',
    endTime: formatAudioTime(duration),
    endAtSourceEnd: true,
  })
}

const updateTrimTime = (field: 'startTime' | 'endTime', event: Event): void => {
  updateTrim({
    [field]: (event.target as HTMLInputElement).value,
    ...(field === 'endTime' ? { endAtSourceEnd: false } : {}),
  })
}

const setCurrentTime = (field: 'startTime' | 'endTime'): void => {
  if (!hasUsableDuration.value) return
  updateTrim({
    [field]: formatAudioTime(currentTime.value),
    ...(field === 'endTime' ? { endAtSourceEnd: false } : {}),
  })
}

const seek = (event: Event): void => {
  const next = Number((event.target as HTMLInputElement).value)
  const duration = usableDuration.value
  if (!Number.isFinite(next) || duration === undefined || !audio.value) return
  const bounded = Math.max(0, Math.min(duration, next))
  audio.value.currentTime = bounded
  currentTime.value = bounded
}

const togglePlayback = async (): Promise<void> => {
  const player = audio.value
  if (!player || props.disabled) return
  playbackError.value = ''
  if (!player.paused) {
    player.pause()
    return
  }
  activateAudioPlayer(player)
  try {
    await player.play()
  } catch {
    deactivateAudioPlayer(player)
    playbackError.value = '当前浏览器无法播放此音频文件。'
  }
}

const onPlay = (): void => {
  if (!audio.value) return
  activateAudioPlayer(audio.value)
  isPlaying.value = true
}

const onPause = (): void => {
  if (audio.value) deactivateAudioPlayer(audio.value)
  isPlaying.value = false
}

const onTimeUpdate = (): void => {
  const player = audio.value
  if (!player || !Number.isFinite(player.currentTime)) return
  const duration = usableDuration.value
  currentTime.value =
    duration === undefined
      ? Math.max(0, player.currentTime)
      : Math.min(duration, player.currentTime)
}

const onEnded = (): void => {
  const duration = usableDuration.value
  if (duration !== undefined) currentTime.value = duration
  onPause()
}
</script>

<template>
  <section class="audio-trim-panel panel" :aria-labelledby="headingId">
    <div class="section-heading">
      <div>
        <p class="eyebrow">试听与截取</p>
        <h2 :id="headingId">音频截取</h2>
      </div>
      <IconClock :size="22" aria-hidden="true" />
    </div>

    <div class="audio-preview">
      <div class="audio-cover" :class="{ 'has-image': Boolean(cover?.previewUrl) }">
        <img v-if="cover?.previewUrl" :src="cover.previewUrl" alt="当前音频封面" />
        <IconMusic v-else :size="38" aria-label="默认音频图标" />
        <button
          type="button"
          class="audio-play-button"
          :disabled="props.disabled || !sourceUrl"
          :aria-label="isPlaying ? '暂停当前音频' : '播放当前音频'"
          @click="togglePlayback"
        >
          <IconPlayerPause v-if="isPlaying" :size="26" aria-hidden="true" />
          <IconPlayerPlay v-else :size="26" aria-hidden="true" />
        </button>
      </div>

      <div class="audio-timeline">
        <div class="audio-time-row">
          <span>{{ formatAudioTime(currentTime) }}</span>
          <span>/</span>
          <span>{{ hasUsableDuration ? formatAudioTime(usableDuration!) : '--:--' }}</span>
        </div>
        <div v-if="activeLyrics.length" class="audio-current-lyrics">
          <span class="visually-hidden">当前歌词：</span>
          <p
            v-for="(lyric, index) in activeLyrics"
            :key="`${lyric.language}-${index}`"
            class="audio-current-lyric"
            :lang="lyric.language === 'und' ? undefined : lyric.language"
          >
            {{ lyric.text }}
          </p>
        </div>
        <label class="visually-hidden" :for="progressId">当前播放进度</label>
        <input
          :id="progressId"
          class="audio-progress"
          type="range"
          min="0"
          :max="usableDuration ?? 0"
          step="1"
          :value="Math.min(currentTime, usableDuration ?? 0)"
          :disabled="props.disabled || !hasUsableDuration"
          @input="seek"
        />
        <p class="field-help">
          {{
            hasUsableDuration
              ? '拖动进度条可定位试听位置。'
              : '未能读取音频总时长，仍可尝试试听，但暂时不能定位或设置截取范围。'
          }}
        </p>
        <p v-if="playbackError" class="field-error" role="alert">{{ playbackError }}</p>
      </div>
    </div>

    <audio
      ref="audio"
      class="visually-hidden"
      :src="sourceUrl"
      preload="metadata"
      @play="onPlay"
      @pause="onPause"
      @ended="onEnded"
      @timeupdate="onTimeUpdate"
      @error="playbackError = '当前浏览器无法播放此音频文件。'"
    />

    <label class="audio-trim-toggle">
      <input
        type="checkbox"
        :checked="trim.enabled"
        :disabled="props.disabled || !hasUsableDuration"
        @change="toggleTrim"
      />
      <span>
        <strong>导出时截取音频片段</strong>
        <small>关闭时导出完整音频。</small>
      </span>
    </label>

    <p v-if="!hasUsableDuration" class="field-help audio-trim-unavailable">
      需要先读取到有效的音频总时长，才能启用截取。
    </p>

    <div v-if="trim.enabled" class="audio-trim-fields">
      <label class="field">
        <span class="field-label">截取开始时间</span>
        <span class="time-input-row">
          <input
            :value="trim.startTime"
            inputmode="text"
            placeholder="00:00"
            :aria-describedby="startHelpId"
            :aria-invalid="Boolean(startTimeError)"
            :disabled="props.disabled"
            @input="updateTrimTime('startTime', $event)"
          />
          <button
            type="button"
            class="icon-button"
            :disabled="props.disabled || !hasUsableDuration"
            aria-label="将当前播放时间设为截取开始时间"
            @click="setCurrentTime('startTime')"
          >
            <IconPlayerTrackNext :size="18" aria-hidden="true" />
          </button>
        </span>
        <span :id="startHelpId" class="field-help">格式：mm:ss</span>
        <span v-if="startTimeError" class="field-error" role="alert">{{ startTimeError }}</span>
      </label>

      <label class="field">
        <span class="field-label">截取结束时间</span>
        <span class="time-input-row">
          <input
            :value="trim.endTime"
            inputmode="text"
            placeholder="00:00"
            :aria-describedby="endHelpId"
            :aria-invalid="Boolean(endTimeError)"
            :disabled="props.disabled"
            @input="updateTrimTime('endTime', $event)"
          />
          <button
            type="button"
            class="icon-button"
            :disabled="props.disabled || !hasUsableDuration"
            aria-label="将当前播放时间设为截取结束时间"
            @click="setCurrentTime('endTime')"
          >
            <IconPlayerTrackNext :size="18" aria-hidden="true" />
          </button>
        </span>
        <span :id="endHelpId" class="field-help">格式：mm:ss</span>
        <span v-if="endTimeError" class="field-error" role="alert">{{ endTimeError }}</span>
      </label>

      <p v-if="trimStatus" class="audio-trim-status">{{ trimStatus }}</p>
    </div>
  </section>
</template>
