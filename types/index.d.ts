export type ModelChoice = 'haiku' | 'sonnet' | 'opus'

export type HistoryItem = { at: number; rough: string; optimized: string }

declare module 'claude-code' {
  interface PluginState {
    'prompt-master': {
      phase: string | null
      model: ModelChoice
      review: boolean
      history: Shaped<HistoryItem[]>
    }
  }
}
