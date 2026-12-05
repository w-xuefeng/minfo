/** User-editable audio-trim intent. Times use the visible `mm:ss` notation. */
export interface AudioTrimRequest {
  readonly enabled: boolean
  readonly startTime: string
  readonly endTime: string
  /** Keeps the initial endpoint tied to an exact (possibly fractional) source duration. */
  readonly endAtSourceEnd?: boolean
}

/** A normalized non-empty output interval, expressed in seconds. */
export interface AudioTrimRange {
  readonly startSeconds: number
  readonly endSeconds: number
  readonly durationSeconds: number
}

export interface AudioTrimValidation {
  readonly range?: AudioTrimRange
  readonly error?: string
}

export const defaultAudioTrimRequest = (): AudioTrimRequest => ({
  enabled: false,
  startTime: '00:00',
  endTime: '00:00',
  endAtSourceEnd: false,
})

/** Formats a non-negative time for both the player and the trim form. */
export const formatAudioTime = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00'
  const wholeSeconds = Math.floor(seconds)
  const minutes = Math.floor(wholeSeconds / 60)
  const remainder = wholeSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
}

export const parseAudioTime = (value: string): number | null => {
  const normalized = value.trim()
  if (!normalized || normalized.startsWith('-')) return null
  const match = /^(\d+):([0-5]\d)$/.exec(normalized)
  if (!match) return null
  const minutes = Number(match[1])
  const seconds = Number(match[2])
  if (!Number.isSafeInteger(minutes) || !Number.isSafeInteger(seconds)) return null
  const total = minutes * 60 + seconds
  return Number.isSafeInteger(total) ? total : null
}

export const validateAudioTrim = (
  request: AudioTrimRequest | undefined,
  sourceDuration: number | undefined,
): AudioTrimValidation => {
  if (!request?.enabled) return {}
  if (!Number.isFinite(sourceDuration) || sourceDuration === undefined || sourceDuration < 0) {
    return { error: '未能读取音频总时长，暂时不能设置截取范围。' }
  }

  const startSeconds = parseAudioTime(request.startTime)
  if (startSeconds === null) return { error: '截取开始时间请使用 mm:ss 格式，且不能为负数。' }
  const parsedEndSeconds = parseAudioTime(request.endTime)
  if (!request.endAtSourceEnd && parsedEndSeconds === null) {
    return { error: '截取结束时间请使用 mm:ss 格式，且不能为负数。' }
  }
  const endSeconds = request.endAtSourceEnd ? sourceDuration : parsedEndSeconds
  if (endSeconds === null) return { error: '截取结束时间请使用 mm:ss 格式，且不能为负数。' }
  if (startSeconds > sourceDuration) return { error: '截取开始时间不能超过音频总时长。' }
  if (endSeconds > sourceDuration) return { error: '截取结束时间不能超过音频总时长。' }
  if (endSeconds < startSeconds) return { error: '截取结束时间不能早于开始时间。' }

  // The source-end sentinel retains fractional precision even though the UI
  // displays whole seconds. If the user sets the start to that same visible
  // endpoint, honor the visible zero-length intent instead of unexpectedly
  // exporting the hidden fractional tail.
  if (
    request.endAtSourceEnd &&
    parsedEndSeconds !== null &&
    startSeconds === parsedEndSeconds
  ) {
    return {}
  }

  // A zero-length interval explicitly means “do not trim”, per the product
  // contract. It must not force the audio-copy path into a needless transcode.
  if (endSeconds === startSeconds) return {}
  return {
    range: {
      startSeconds,
      endSeconds,
      durationSeconds: endSeconds - startSeconds,
    },
  }
}
