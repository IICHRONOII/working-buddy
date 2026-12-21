# working-buddy

A small Claude Code add-on. While Claude works, a little pixel-art robot and a progress bar appear above the prompt box, with a line saying what Claude is doing right now (reading a file, searching, editing, running a command, updating an artifact). The robot holds a different prop for each kind of work and does a happy hop when the turn is done. On a big job (5 or more steps) he powers up: energy swirls around him, a flash, and he turns golden with a little crown for the rest of that job. When Claude uses sub-agents, a mini robot in its own shirt colour beams in beside him for each one, holding a tiny tool for what it is doing, and hops when it finishes (up to six are drawn; the text counts them all). In the terminal he is a small text face beside the same bar.

When Claude keeps a task list, the bar is real: it shows tasks done out of all of them. Without a list it fills a little with each step and shows the step count instead. Up to four sub-agents get a row of their own under the bar, with what they were sent to do, what they are on now, and their own progress. Press Open on a row to read what that sub-agent is doing. The little meter beside each bar shows how hard they are working, from "taking it easy" to "flat out", judged by how many steps they started in the last minute. Anyone working hard speeds up and sweats.

When Claude is stuck until you answer (a permission prompt or a question box), he turns blue, waves and says what he needs and how long he has been waiting. When Claude finishes with a question for you, he keeps his colours, waves with a "?" and shows the question until your next message.

Type `/power-up` to make him power up any time.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install working-buddy --marketplace IICHRONOII/working-buddy
```

Answer `y` to add the marketplace, then pick a scope (user scope makes it show in every session).

From a shell:

```
claude plugin install working-buddy --marketplace IICHRONOII/working-buddy
```

In the Claude desktop app: click + next to the prompt box, then Plugins, Add marketplace with `IICHRONOII/working-buddy`, then Add plugin.
