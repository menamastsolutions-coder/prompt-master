import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { HistoryItem, ModelChoice } from '../types'

// Prompt Master: 1 Read -> 2 Ask -> 3 Optimize, then review or send.

const MODELS: ModelChoice[] = ['haiku', 'sonnet', 'opus']
const MODEL_LABEL: Record<ModelChoice, string> = { haiku: 'Haiku', sonnet: 'Sonnet', opus: 'Opus' }
const HISTORY_MAX = 30
const PANE = 'prompt-master-history'

const phase = atom({ plugin: 'prompt-master', key: 'phase' } as const, null)
const model = atom({ plugin: 'prompt-master', key: 'model' } as const, 'sonnet')
const review = atom({ plugin: 'prompt-master', key: 'review' } as const, true)
const history = atom({ plugin: 'prompt-master', key: 'history' } as const, [], { shape: 'history-1' })

const READ_SYSTEM = `You are a Prompt Master. You read a rough prompt someone is about to send to an AI assistant and find what is missing or unclear: goal, audience, tone, format, constraints, context.
Return 0 to 4 short clarifying questions, only the ones whose answers would really change the result (0 if the prompt is already clear).
For each question give 2 to 3 short likely answers as options.
Write the questions and options in the same language as the rough prompt.`

const OPTIMIZE_SYSTEM = `You are a Prompt Master. Rewrite the rough prompt into one optimized prompt using this framework, keeping only the parts that apply:
Role, Task, Context, Format, Examples, Constraints.
Use the user's answers to the clarifying questions, if any. Do not invent facts beyond them; where something is unknown, leave a short [placeholder].
Write in the same language as the rough prompt.
Return only the optimized prompt itself: no preamble, no explanation, no code fences.`

// The API refuses maxItems, and minItems above 1, with a 400: parseQuestions holds the counts instead.
const QUESTIONS_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          question: { type: 'string' },
          options: { type: 'array', items: { type: 'string' } },
        },
        required: ['question', 'options'],
        additionalProperties: false,
      },
    },
  },
  required: ['questions'],
  additionalProperties: false,
}

type Question = { question: string; options: string[] }

function parseQuestions(text: string): Question[] {
  try {
    const parsed = JSON.parse(text) as { questions?: unknown }
    if (!Array.isArray(parsed.questions)) return []

    return parsed.questions
      .filter(
        (q): q is Question =>
          typeof q?.question === 'string' &&
          Array.isArray(q?.options) &&
          q.options.length >= 2 &&
          q.options.every((o: unknown) => typeof o === 'string'),
      )
      .slice(0, 4)
      .map(q => ({ question: q.question, options: q.options.slice(0, 3) }))
  } catch {
    return []
  }
}

function isModel(value: unknown): value is ModelChoice {
  return value === 'haiku' || value === 'sonnet' || value === 'opus'
}

function isHistory(value: unknown): value is HistoryItem[] {
  return (
    Array.isArray(value) &&
    value.every(
      i => typeof i?.at === 'number' && typeof i?.rough === 'string' && typeof i?.optimized === 'string',
    )
  )
}

function oneLine(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim()

  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
}

let isBusy = false

async function improve($: EngineInterface, draft: string, isQuick: boolean) {
  if (isBusy) {
    $.ui.toast('Prompt Master is already working on it')

    return
  }

  if (draft.trim() === '') {
    $.ui.toast('Type your rough prompt first, then press Prompt Master')

    return
  }

  isBusy = true
  const chosen = await read($, model)

  try {
    const answers: string[] = []

    if (!isQuick) {
      // 1. Read
      await update($, phase, () => `Reading your prompt (${MODEL_LABEL[chosen]})…`)
      const reading = await $.model.complete({
        model: chosen,
        system: READ_SYSTEM,
        prompt: `Rough prompt:\n${draft}`,
        schema: QUESTIONS_SCHEMA,
        maxTokens: 1500,
      })

      if (!reading.isAnswered) {
        const why = reading.reason === 'api-error' ? `API error ${reading.status ?? 'no response'}` : reading.reason
        $.ui.toast(`Prompt Master could not read the prompt (${why}); your draft is untouched`)

        return
      }

      // 2. Ask
      const questions = parseQuestions(reading.text)

      for (const [i, q] of questions.entries()) {
        await update($, phase, () => `Question ${i + 1} of ${questions.length}…`)
        try {
          const answer = await $.ui.ask(q.question, { header: 'Prompt', options: q.options })
          answers.push(`Q: ${q.question}\nA: ${answer}`)
        } catch {
          $.ui.toast('Prompt Master cancelled; your draft is untouched')

          return
        }
      }
    }

    // 3. Optimize
    await update($, phase, () => `Optimizing (${MODEL_LABEL[chosen]})…`)
    const optimized = await $.model.complete({
      model: chosen,
      system: OPTIMIZE_SYSTEM,
      prompt:
        `Rough prompt:\n${draft}\n\n` +
        (answers.length > 0 ? `Clarifying answers:\n${answers.join('\n\n')}` : 'No clarifying questions were asked.'),
      maxTokens: 4000,
    })

    const text = optimized.isAnswered ? optimized.text.trim() : ''

    if (text === '') {
      $.ui.toast('Prompt Master could not optimize the prompt; your draft is untouched')

      return
    }

    // Keep it in the history, newest first, across sessions.
    const item: HistoryItem = { at: await $.clock.now(), rough: draft, optimized: text }
    const next = [item, ...(await read($, history))].slice(0, HISTORY_MAX)
    await update($, history, () => next)
    await $.store.set('history', next)

    // Review in the box, or send straight to Claude.
    if (await read($, review)) {
      await $.prompt.fill({ text })
      $.ui.toast('Optimized prompt is in the box: edit it if you like, then press Enter')
    } else {
      await $.prompt.fill({ text: '' })
      void $.prompt.submit({ text })
    }
  } finally {
    isBusy = false
    await update($, phase, () => null)
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'prompt-master',
      description: 'Improve a rough prompt: read it, ask questions, optimize it',
    })
    await $.command.register({
      name: 'prompt-master-quick',
      description: 'Improve a rough prompt right away, with no questions',
    })

    // Saved choices from earlier sessions.
    const savedModel = await $.store.get('model')
    if (isModel(savedModel)) await update($, model, () => savedModel)
    const savedReview = await $.store.get('review')
    if (typeof savedReview === 'boolean') await update($, review, () => savedReview)
    const savedHistory = await $.store.get('history')
    if (isHistory(savedHistory)) await update($, history, () => savedHistory)

    return next(e)
  })

  // The row directly above the prompt box, drawn on every surface.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) {
      return next(e)
    }

    const { Box, Button, Text } = $.ui.resolve(e)
    const working = await read($, phase)
    const chosen = await read($, model)
    const isReview = await read($, review)

    const run = (isQuick: boolean) => async () => {
      const { text } = await $.prompt.read()
      await improve($, text, isQuick)
    }

    const cycleModel = async () => {
      const nextModel = MODELS[(MODELS.indexOf(chosen) + 1) % MODELS.length]
      await update($, model, () => nextModel)
      await $.store.set('model', nextModel)
    }

    const toggleReview = async () => {
      await update($, review, () => !isReview)
      await $.store.set('review', !isReview)
    }

    return (
      <Box gap="sm" alignItems="center" flexWrap="wrap">
        <Button key="pm" variant="primary" label="✨ Prompt Master" onPress={run(false)} />
        <Button key="quick" label="⚡ Quick" onPress={run(true)} />
        <Button key="model" label={`Model: ${MODEL_LABEL[chosen]}`} onPress={cycleModel} />
        <Button key="review" label={isReview ? 'Review first: on' : 'Review first: off'} onPress={toggleReview} />
        <Button key="history" label="History" onPress={() => $.ui.open({ id: PANE, title: 'Prompt Master history' })} />
        <Text dimColor>{working ?? 'Type a rough prompt, then press'}</Text>
      </Box>
    )
  })

  // History pane: newest first, Use puts a prompt back in the box.
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const items = await read($, history)

    const clear = async () => {
      await update($, history, () => [])
      await $.store.set('history', [])
    }

    return (
      <Box flexDirection="column" gap="sm">
        {items.length === 0 && <Text dimColor>No optimized prompts yet.</Text>}
        {items.map((item, i) => (
          <Box key={`h${item.at}`} flexDirection="column">
            <Text bold>{oneLine(item.optimized, 160)}</Text>
            <Text dimColor>From: {oneLine(item.rough, 80)}</Text>
            <Box gap="sm">
              <Button key={`use${i}`} label="Use" onPress={() => $.prompt.fill({ text: item.optimized })} />
              <Button key={`orig${i}`} label="Use original" onPress={() => $.prompt.fill({ text: item.rough })} />
            </Box>
          </Box>
        ))}
        {items.length > 0 && <Button key="clear" label="Clear history" onPress={clear} />}
      </Box>
    )
  })

  // Typed versions: /prompt-master <text> and /prompt-master-quick <text>
  on('command.run', { command: 'prompt-master' }, async ($, e) => {
    if (e.args.trim() === '') {
      return { text: 'Usage: /prompt-master <your rough prompt>', isTextDisplayOnly: true }
    }

    void improve($, e.args, false)

    return { text: 'Prompt Master is working on it…', isTextDisplayOnly: true }
  })

  on('command.run', { command: 'prompt-master-quick' }, async ($, e) => {
    if (e.args.trim() === '') {
      return { text: 'Usage: /prompt-master-quick <your rough prompt>', isTextDisplayOnly: true }
    }

    void improve($, e.args, true)

    return { text: 'Prompt Master is working on it…', isTextDisplayOnly: true }
  })
}
