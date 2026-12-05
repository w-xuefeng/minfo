let activePlayer: HTMLMediaElement | null = null

/** Ensures MINFO preview players never play concurrently on the same page. */
export const activateAudioPlayer = (player: HTMLMediaElement): void => {
  if (activePlayer && activePlayer !== player) activePlayer.pause()
  activePlayer = player
}

export const deactivateAudioPlayer = (player: HTMLMediaElement): void => {
  if (activePlayer === player) activePlayer = null
}

export const stopAudioPlayer = (player: HTMLMediaElement | null): void => {
  if (!player) return
  player.pause()
  deactivateAudioPlayer(player)
}
