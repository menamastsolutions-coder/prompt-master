# Prompt Master

A Claude Code mod that adds a **✨ Prompt Master** row directly above the prompt box. Type a rough prompt, press the button, and it:

1. **Reads** your draft and finds what is missing or unclear.
2. **Asks** up to 4 short clarifying questions (pick a suggested answer, or type your own).
3. **Optimizes** the prompt with the Role + Task + Context + Format + Examples + Constraints framework, in the same language you wrote in.
4. **Puts it in the box for review**: edit it if you like, then press Enter.

## The row

| Button | What it does |
| --- | --- |
| **✨ Prompt Master** | Read, ask, optimize |
| **⚡ Quick** | Optimize right away, no questions |
| **Model: Sonnet** | Press to switch between Haiku (fastest), Sonnet and Opus (best). Remembered across sessions |
| **Review first: on/off** | On: the optimized prompt goes in the box for you to check. Off: it is sent to Claude straight away. Remembered across sessions |
| **History** | Opens a panel with your last 30 optimized prompts. **Use** puts one back in the box; **Use original** puts back the rough version |

Next to the buttons, the row shows what Prompt Master is doing: reading, question 2 of 3, optimizing.

You can also type `/prompt-master <rough prompt>` or `/prompt-master-quick <rough prompt>`.

Closing a question or any error leaves your draft untouched. Each full run makes two extra model calls (Quick makes one), counted in your usage.

The row shows in local sessions once the session has started: send your first message, then it appears.

## Install

At the prompt of a terminal session:

```
/plugin install prompt-master --marketplace menamastsolutions-coder/prompt-master
```

Answer `y` to add the marketplace, then pick a scope.

From a shell:

```
claude plugin install prompt-master --marketplace menamastsolutions-coder/prompt-master
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `menamastsolutions-coder/prompt-master`, then Add plugin.

To update after a new version: in Plugins, open the marketplace and press **Sync** (or run `/plugin marketplace update prompt-master`), then start a new session.

## Also in this marketplace: Usage Meter

A second mod, `usage-meter`, adds a usage row above the prompt box:

- **This session:** what this session has cost so far, and how full the context window is.
- **Today:** what today's sessions have cost together (counted from when the mod is installed).
- **5-hour limit** and **Weekly limit:** how much of your plan's limits you have used, with a colored bar (green, then orange past 70%, red past 90%) and when each resets. These show after Claude's first reply, on a subscription plan.

Costs are estimates worked out on your computer, not your bill.

Install it the same way:

```
/plugin install usage-meter --marketplace menamastsolutions-coder/prompt-master
```

In the desktop app: + → Plugins → Sync the prompt-master marketplace → Add plugin on **usage-meter**.
