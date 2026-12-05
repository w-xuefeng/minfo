import { describe, expect, it, vi } from 'vitest'

import { activateAudioPlayer, stopAudioPlayer } from './audio-player-coordinator'

describe('audio player coordinator', () => {
  it('pauses the prior player when another MINFO preview becomes active', () => {
    const first = document.createElement('audio')
    const second = document.createElement('audio')
    const pause = vi.spyOn(first, 'pause')

    activateAudioPlayer(first)
    activateAudioPlayer(second)

    expect(pause).toHaveBeenCalledOnce()
    stopAudioPlayer(second)
  })

  it('stops and deactivates a preview safely', () => {
    const player = document.createElement('audio')
    const pause = vi.spyOn(player, 'pause')
    activateAudioPlayer(player)

    stopAudioPlayer(player)
    const next = document.createElement('audio')
    activateAudioPlayer(next)
    stopAudioPlayer(next)

    expect(pause).toHaveBeenCalledOnce()
  })
})
