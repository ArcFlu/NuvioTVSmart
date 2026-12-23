// Pausing is often about looking at the frame, so nothing may cover it for long: the
// controls fade, the details screen waits, and Down clears both until the next key.
export const PAUSE_CONTROLS_HIDE_DELAY_MS = 5000;
// A Down pressed just after the controls faded was meant to dismiss them, not reopen them.
export const PAUSE_CLEAR_DISMISS_GRACE_MS = 1500;

/** Buffering also stops playback, but nobody asked for it. */
export function isPausedByViewer(screen) {
  return Boolean(screen.paused && !screen.isBufferingForPauseOverlay?.());
}

export function isDismissRightAfterPauseClear(screen, now = Date.now()) {
  const clearedAt = Number(screen.pauseControlsClearedAt || 0);
  return Boolean(screen.paused && clearedAt > 0 && now - clearedAt < PAUSE_CLEAR_DISMISS_GRACE_MS);
}
