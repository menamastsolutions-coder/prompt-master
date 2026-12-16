export type Limit = { kind: string; percentUsed: number; resetsAt?: string }

export type Snapshot = {
  sessionUsd: number | null
  contextPercent: number | null
  limits: Limit[]
}

declare module 'claude-code' {
  interface PluginState {
    'usage-meter': {
      snapshot: Snapshot | null
      todayUsd: number
      countedUsd: number
    }
  }
}
