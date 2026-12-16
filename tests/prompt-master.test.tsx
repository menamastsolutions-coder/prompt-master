import { expect, test } from 'claude-code/testing'

const BAND = {
  plugin: 'prompt-master',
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

const USAGE = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }

test('the model button cycles Sonnet -> Opus -> Haiku', async ($, on) => {
  on('store.set', () => ({ value: { isSet: true, version: 1 } }))
  on('clock.now', () => ({ value: 1000 }))

  const ui = await $.ui.mount(BAND)
  expect((await ui.find({ type: 'Button', key: 'model' }))?.text).toBe('Model: Sonnet')
  await ui.press({ key: 'model' })
  expect((await ui.find({ type: 'Button', key: 'model' }))?.text).toBe('Model: Opus')
  await ui.press({ key: 'model' })
  expect((await ui.find({ type: 'Button', key: 'model' }))?.text).toBe('Model: Haiku')
  await ui.unmount()
})

test('quick mode puts the optimized prompt in the box for review and keeps it in history', async ($, on) => {
  const filled: string[] = []
  const submitted: string[] = []
  let completions = 0

  on('store.set', () => ({ value: { isSet: true, version: 1 } }))
  on('clock.now', () => ({ value: 1000 }))
  on('prompt.read', () => ({ value: { text: 'write an email', cursor: 14 } }))
  on('model.complete', () => {
    completions += 1

    return { value: { isAnswered: true as const, text: 'ROLE: writer. TASK: write an email.', usage: USAGE, model: 'sonnet' } }
  })
  on('prompt.fill', (_, e) => {
    filled.push(e.text)

    return { isFilled: true, text: e.text, cursor: e.text.length }
  })
  on('prompt.submit', (_, e) => {
    submitted.push(e.text)

    return { drop: 'test' }
  })

  const ui = await $.ui.mount(BAND)
  await ui.press({ key: 'quick' })

  expect(completions).toBe(1)
  expect(filled).toEqual(['ROLE: writer. TASK: write an email.'])
  expect(submitted).toEqual([])
  await ui.unmount()

  const pane = await $.ui.mount({
    plugin: 'prompt-master',
    component: 'Pane',
    requestId: 'prompt-master-history',
    surface: 'desktop',
    props: {
      title: 'Prompt Master history',
      isFocused: false,
      bodyColumns: 60,
      placement: 'dock',
      scroll: { offset: 0, bodyRows: 20 },
      view: {},
    },
  })
  expect((await pane.find({ type: 'Text', text: /ROLE: writer/ }))?.text).toBe('ROLE: writer. TASK: write an email.')
  await pane.unmount()
})

test('with review off, the optimized prompt is sent', async ($, on) => {
  const submitted: string[] = []

  on('store.set', () => ({ value: { isSet: true, version: 1 } }))
  on('clock.now', () => ({ value: 1000 }))
  on('prompt.read', () => ({ value: { text: 'write an email', cursor: 14 } }))
  on('model.complete', () => ({ value: { isAnswered: true as const, text: 'OPTIMIZED', usage: USAGE, model: 'sonnet' } }))
  on('prompt.fill', (_, e) => ({ isFilled: true, text: e.text, cursor: e.text.length }))
  on('prompt.submit', (_, e) => {
    submitted.push(e.text)

    return { drop: 'test' }
  })

  const ui = await $.ui.mount(BAND)
  await ui.press({ key: 'review' })
  expect((await ui.find({ type: 'Button', key: 'review' }))?.text).toBe('Review first: off')
  await ui.press({ key: 'quick' })
  expect(submitted).toEqual(['OPTIMIZED'])
  await ui.unmount()
})
