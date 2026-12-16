# Prompt Master

A Claude Code mod that adds a **✨ Prompt Master** button beside the prompt box. Type a rough prompt, press the button, and it:

1. **Reads** your draft and finds what is missing or unclear.
2. **Asks** up to 4 short clarifying questions (with suggested answers, or type your own).
3. **Optimizes** the prompt with the Role + Task + Context + Format + Examples + Constraints framework, in the same language you wrote in.
4. **Sends** the optimized prompt to Claude for you.

Closing a question or any error leaves your draft untouched. Each press makes two extra Sonnet calls, counted in your session usage.

The button shows on the terminal and in the desktop app's Code tab.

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

This repository is private: it installs only for people who can read it on GitHub and whose machine already holds a git credential for github.com (an SSH key, or `gh auth login` then `gh auth setup-git`).
