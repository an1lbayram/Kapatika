export type ShutdownPlan = {
  totalSeconds: number
  preWaitSeconds: number
  shutdownTSeconds: number
}

export type ShutdownState =
  | { kind: 'idle' }
  | { kind: 'prewait'; endsAtEpochMs: number; totalSeconds: number }
  | { kind: 'scheduled'; shutdownTSeconds: number; targetEpochMs: number; totalSeconds: number }

export type ApiResult<T> = { ok: true; value: T } | { ok: false; error: string }

// Dosya tabanlı durum kalıcılığı için dosya adı (userData dizini altında).
export const SHUTDOWN_STATE_FILE_NAME = 'shutdown-state.json'

