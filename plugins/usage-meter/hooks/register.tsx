import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, SessionUsage } from 'claude-code'

import type { Limit, Snapshot } from '../types'

// Usage row: this session, today, and the account's 5-hour and weekly limits.
// Costs are client-side estimates, not the bill.

const snapshot = atom({ plugin: 'usage-meter', key: 'snapshot' } as const, null)
const todayUsd = atom({ plugin: 'usage-meter', key: 'todayUsd' } as const, 0)
// How much of this session's cost is already added to today's total.
const countedUsd = atom({ plugin: 'usage-meter', key: 'countedUsd' } as const, 0)

const LIMIT_LABEL: Record<string, string> = { five_hour: '5-hour limit', seven_day: 'Weekly limit', spend_limit: 'Spend limit' }

function dayKey(ms: number): string {
  const d = new Date(ms)

  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function money(usd: number): string {
  return usd < 10 ? `$${usd.toFixed(2)}` : `$${usd.toFixed(1)}`
}

function resetLabel(iso: string | undefined, nowMs: number): string {
  if (!iso) return ''
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return ''
  const time = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`
  if (dayKey(at.getTime()) === dayKey(nowMs)) return `resets ${time}`
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][at.getDay()]

  return `resets ${day} ${time}`
}

function levelColor(percent: number): 'success' | 'warning' | 'error' {
  return percent >= 90 ? 'error' : percent >= 70 ? 'warning' : 'success'
}

function toSnapshot(usage: Pick<SessionUsage, 'context' | 'rateLimits' | 'cost'>): Snapshot {
  return {
    sessionUsd: usage.cost?.usd ?? null,
    contextPercent: usage.context.percent ?? null,
    limits: usage.rateLimits.map(l => ({ kind: l.kind, percentUsed: l.percentUsed, resetsAt: l.resetsAt })),
  }
}

// Adds what this session spent since the last reading to today's total.
async function countToday($: EngineInterface, sessionUsd: number | null) {
  if (sessionUsd === null) return
  const already = await read($, countedUsd)
  const delta = Math.max(0, sessionUsd - already)
  await update($, countedUsd, () => sessionUsd)

  const today = dayKey(await $.clock.now())
  const saved = (await $.store.get('today')) as { day?: unknown; usd?: unknown } | undefined
  const base = saved?.day === today && typeof saved.usd === 'number' ? saved.usd : 0
  const total = base + delta
  await $.store.set('today', { day: today, usd: total })
  await update($, todayUsd, () => total)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    const usage = await $.session.usage()
    await update($, snapshot, () => toSnapshot(usage))
    // A resumed session's earlier cost was counted on its own day already.
    await update($, countedUsd, () => usage.cost?.usd ?? 0)

    const today = dayKey(await $.clock.now())
    const saved = (await $.store.get('today')) as { day?: unknown; usd?: unknown } | undefined
    await update($, todayUsd, () => (saved?.day === today && typeof saved.usd === 'number' ? saved.usd : 0))

    return result
  })

  // Pushed after each turn and when a limit moves a point.
  on('session.measure', async ($, e, next) => {
    await update($, snapshot, () => toSnapshot(e))
    await countToday($, e.cost?.usd ?? null)

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) {
      return next(e)
    }

    const snap = await read($, snapshot)
    if (snap === null) {
      return next(e)
    }

    const { Box, Text } = $.ui.resolve(e)
    const today = await read($, todayUsd)
    const now = await $.clock.now()
    const isTerminal = e.surface === 'terminal'

    const bar = (percent: number, key: string) => (
      <Box key={key} width={10} height={isTerminal ? 1 : 0.3} backgroundColor={isTerminal ? 'userMessageBackground' : 'promptBorder'}>
        <Box width={`${Math.min(100, Math.max(0, Math.round(percent)))}%`} height={isTerminal ? 1 : 0.3} backgroundColor={levelColor(percent)} />
      </Box>
    )

    const limit = (l: Limit) => (
      <Box key={l.kind} gap="sm" alignItems="center">
        <Text>{LIMIT_LABEL[l.kind] ?? l.kind}</Text>
        {bar(l.percentUsed, `bar-${l.kind}`)}
        <Text color={levelColor(l.percentUsed)}>{`${Math.round(l.percentUsed)}%`}</Text>
        <Text dimColor>{resetLabel(l.resetsAt, now)}</Text>
      </Box>
    )

    return (
      <Box flexDirection="column">
        <Box gap="md" flexWrap="wrap">
          <Text>
            {'This session: '}
            {snap.sessionUsd === null ? '—' : `${money(snap.sessionUsd)} (est.)`}
          </Text>
          {snap.contextPercent !== null && <Text>{`Context: ${Math.round(snap.contextPercent)}%`}</Text>}
          <Text>{`Today: ${money(today)} (est.)`}</Text>
        </Box>
        <Box gap="md" flexWrap="wrap">
          {snap.limits.length === 0 ? <Text dimColor>Plan limits show after Claude's first reply</Text> : snap.limits.map(limit)}
        </Box>
      </Box>
    )
  })
}
