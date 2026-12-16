import type { EngineInterface, Register } from 'claude-code'

// Prompt Master: 1 Read -> 2 Ask -> 3 Optimize, then hand the result to Claude.
const MODEL = 'sonnet'

const READ_SYSTEM = `You are a Prompt Master. You read a rough prompt someone is about to send to an AI assistant and find what is missing or unclear: goal, audience, tone, format, constraints, context.
Return 0 to 4 short clarifying questions, only the ones whose answers would really change the result (0 if the prompt is already clear).
For each question give 2 to 3 short likely answers as options.
Write the questions and options in the same language as the rough prompt.`

const OPTIMIZE_SYSTEM = `You are a Prompt Master. Rewrite the rough prompt into one optimized prompt using this framework, keeping only the parts that apply:
Role, Task, Context, Format, Examples, Constraints.
Use the user's answers to the clarifying questions. Do not invent facts beyond them.
Write in the same language as the rough prompt.
Return only the optimized prompt itself: no preamble, no explanation, no code fences.`

const QUESTIONS_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      maxItems: 4,
      items: {
        type: 'object',
        properties: {
          question: { type: 'string' },
          options: { type: 'array', minItems: 2, maxItems: 3, items: { type: 'string' } },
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
          q.options.every((o: unknown) => typeof o === 'string'),
      )
      .slice(0, 4)
  } catch {
    return []
  }
}


let isBusy = false

async function improve($: EngineInterface, draft: string) {
  if (isBusy) {
    $.ui.toast('Prompt Master is already working on it')

    return
  }

  if (draft.trim() === '') {
    $.ui.toast('Type your rough prompt first, then press Prompt Master')

    return
  }

  isBusy = true

  try {
    // 1. Read
    $.ui.status('Prompt Master: reading your prompt…')
    const read = await $.model.complete({
      model: MODEL,
      system: READ_SYSTEM,
      prompt: `Rough prompt:\n${draft}`,
      schema: QUESTIONS_SCHEMA,
      maxTokens: 1500,
    })

    if (!read.isAnswered) {
      $.ui.toast('Prompt Master could not read the prompt; your draft is untouched')

      return
    }

    // 2. Ask
    const answers: string[] = []

    for (const q of parseQuestions(read.text)) {
      $.ui.status('Prompt Master: waiting for your answer…')
      try {
        const answer = await $.ui.ask(q.question, { header: 'Prompt', options: q.options })
        answers.push(`Q: ${q.question}\nA: ${answer}`)
      } catch {
        $.ui.toast('Prompt Master cancelled; your draft is untouched')

        return
      }
    }

    // 3. Optimize
    $.ui.status('Prompt Master: optimizing…')
    const optimized = await $.model.complete({
      model: MODEL,
      system: OPTIMIZE_SYSTEM,
      prompt:
        `Rough prompt:\n${draft}\n\n` +
        (answers.length > 0 ? `Clarifying answers:\n${answers.join('\n\n')}` : 'No clarifying questions were needed.'),
      maxTokens: 4000,
    })

    if (!optimized.isAnswered || optimized.text.trim() === '') {
      $.ui.toast('Prompt Master could not optimize the prompt; your draft is untouched')

      return
    }

    // Hand the optimized prompt to Claude.
    await $.prompt.fill({ text: '' })
    void $.prompt.submit({ text: optimized.text.trim() })
  } finally {
    isBusy = false
    $.ui.status(undefined)
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'prompt-master',
      description: 'Improve a rough prompt: read it, ask questions, optimize, then send it',
    })

    return next(e)
  })

  // The button: a row directly above the prompt box, drawn on every surface.
  on('ui.render', { component: 'AbovePrompt' }, ($, e, next) => {
    if (e.props.hasSurvey) {
      return next(e)
    }

    const { Box, Button, Text } = $.ui.resolve(e)

    const press = async () => {
      const { text } = await $.prompt.read()
      await improve($, text)
    }

    return (
      <Box gap="sm" alignItems="center">
        <Button key="pm" label="✨ Prompt Master" onPress={press} />
        <Text dimColor>Type a rough prompt, then press to improve it</Text>
      </Box>
    )
  })

  // Backup: /prompt-master <rough prompt>
  on('command.run', { command: 'prompt-master' }, async ($, e) => {
    if (e.args.trim() === '') {
      return { text: 'Usage: /prompt-master <your rough prompt>', isTextDisplayOnly: true }
    }

    void improve($, e.args)

    return { text: 'Prompt Master is working on it…', isTextDisplayOnly: true }
  })
}
