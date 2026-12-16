import { expect, test } from 'claude-code/testing'

const BAND = {
  plugin: 'usage-meter',
  component: 'AbovePrompt',
  surface: 'desktop',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
    rows: [],
  },
} as const

const CONTEXT = { tokens: 1000, window: 200000, percent: 12 }

test('the row shows the session, today and the plan limits', async ($, on) => {
  const store: Record<string, unknown> = {}
  on('clock.now', () => ({ value: new Date(2026, 11, 16, 9, 0).getTime() }))
  on('store.get', (_, e) => ({ value: store[e.key] }))
  on('store.set', (_, e) => {
    store[e.key] = e.value

    return { value: { isSet: true, version: 1 } }
  })
  on('session.usage', () => ({
    value: { startedAt: 0, context: CONTEXT, rateLimits: [], cost: { usd: 0 } },
  }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.measure', (_, e) => ({ changed: e.changed }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.session.measure({
    context: { ...CONTEXT, percent: 37 },
    rateLimits: [
      { kind: 'five_hour', percentUsed: 23 },
      { kind: 'seven_day', percentUsed: 91.5 },
    ],
    cost: { usd: 0.42 },
    changed: ['cost'],
  })

  const ui = await $.ui.mount(BAND)
  expect((await ui.find({ type: 'Text', text: /This session/ }))?.text).toBe('This session: $0.42 (est.)')
  expect((await ui.find({ type: 'Text', text: /Context/ }))?.text).toBe('Context: 37%')
  expect((await ui.find({ type: 'Text', text: /Today/ }))?.text).toBe('Today: $0.42 (est.)')
  expect((await ui.find({ type: 'Text', text: /^23%$/ }))?.text).toBe('23%')
  expect((await ui.find({ type: 'Text', text: /^92%$/ }))?.text).toBe('92%')
  expect((await ui.find({ type: 'Text', text: /Weekly limit/ }))?.text).toBe('Weekly limit')
  await ui.unmount()
})
