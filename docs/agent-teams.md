# Agent teams: reference copy

Saved copy of the Claude Code "agent teams" docs, for use in any session on this project.
Sources (check these for updates; the feature is experimental and changes):
- https://code.claude.com/docs/en/agent-teams
- https://code.claude.com/docs/en/claude-code-on-the-web ("Use subagents and agent teams")

Fetched 2026-12-07.

---

## Turning it on for this project (already done)

`.claude/settings.json` in this repo contains:

```json
{
  "env": {
    "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "1"
  }
}
```

Any new Claude Code session on this repo picks it up. To turn it on for *every* cloud project, add
`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` under Environment variables in the cloud environment's settings
(environment menu in the session title bar > Edit). Agent teams are off by default in cloud sessions.
To turn it off, set the value to `"0"`.

Example request for this game:

```text
Make an agent team: an "art" teammate (tools/build_sprites, src/sprites.js), a "music" teammate
(src/audio.js) and a "code" teammate (src/game.js, src/world.js). Have them message each other
directly as they go, and each own only their own files.
```

---

## 1. What agent teams are

- One session is the **team lead**. It coordinates work, assigns tasks and combines the results.
- **Teammates** are separate Claude Code instances, each with its own context window, and they
  **message each other directly**.
- You can also message any teammate yourself without going through the lead.

### Teams vs. subagents

| | Subagents | Agent teams |
|---|---|---|
| Context | Own context window; results return to the caller | Own context window; fully independent |
| Communication | Report a result back to the caller (named subagents can also message each other) | Teammates message each other directly |
| Coordination | Main agent manages all the work | Self-coordination by messages, plus a shared task list |
| Best for | Focused tasks where only the result matters | Complex work that needs discussion and collaboration |
| Token cost | Lower | Higher: each teammate is a separate Claude instance |

## 2. When to use them

**Good for:**
- Research and review: teammates look into different aspects, then share and challenge findings.
- New features where each teammate owns a separate piece.
- Debugging with competing theories tested in parallel.
- Cross-layer work, for example front end, back end and tests.

**Avoid for:**
- Step-by-step tasks.
- Edits to the same file.
- Work with many dependencies.

For these, one session or plain subagents work better.

## 3. Enabling

Set `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` in the shell, or in the `env` block of settings.json as shown above.

- **Teams can form without being asked.** While teams are on, any subagent Claude gives a name launches as a teammate.
- **Interactive sessions only.** Teammates need an interactive session. Under `claude -p` and the Agent SDK, no teammates are spawned.
- **Turning it off.** Setting the value to `0` in settings.json switches it off with no new session needed. Project or local settings, or `--settings`, can switch it back on. Managed settings apply last.

## 4. Starting a team

Describe the task and the teammates in plain words, for example:

```text
I'm designing a CLI tool that helps developers track TODO comments across
their codebase. Spawn three teammates to explore this from different angles:
one on UX, one on technical architecture, one playing devil's advocate.
```

- **Subagents instead of a team.** Claude may still use subagents, and they show in the same agent panel. If so, ask again and explicitly ask for an **agent team**.
- **Size and model.** You can set both, for example: `Spawn 4 teammates to refactor these modules in parallel. Use Sonnet for each teammate.`
- **Plan first.** Put the lead in plan mode before spawning, and teammates also plan first (see section 9).

## 5. Display modes

- **In-process** (default): every teammate runs in your main terminal. Pick one with the arrow keys in the agent panel, press Enter to view it, and type to message it.
- **Split panes**: each teammate gets its own pane. Needs tmux or iTerm2. With iTerm2 you need the `it2` CLI and must turn on Settings > General > Magic > Enable Python API.
  - Set it in `~/.claude/settings.json`: `{ "teammateMode": "auto" }`. Other values are `"tmux"` and `"iterm2"`.
  - Per-session flag: `claude --teammate-mode auto`.
  - `tmux -CC` inside iTerm2 is the suggested way into tmux.

## 6. Controlling teammates (agent panel, in-process)

| Key | Action |
|---|---|
| Up / Down | Select a teammate |
| Enter | Open its transcript and message it |
| Escape | Clear the selection. While viewing a teammate, interrupts its current turn |
| `x` | Stop the selected teammate |
| Ctrl+T | Show or hide the task list |
| Shift+Tab (while viewing a teammate) | Cycle its permission mode |

- **Idle rows.** These hide 30 seconds after everyone is idle. The teammate keeps running and you can still message it by name. Beyond three idle teammates, the rest collapse into `N idle agents`.
- **Commands while viewing a teammate.** Plain text and skills go to the teammate. Built-in commands (`/compact`, `/clear`, `/rewind`, `/model`, `/fast`) act on the lead.
- **Fixed settings.** A teammate's model and fast mode are set when it spawns.
- **Graceful stop.** For example `Ask the researcher teammate to shut down`. It can agree, or refuse and explain why.

## 7. Shared task list

- **States.** Tasks are pending, in progress or completed.
- **Blocked tasks.** A task can depend on others and stays blocked until they're done. Blocked tasks unblock automatically.
- **Claiming.** The lead can assign tasks, or teammates take the next free unblocked task themselves. File locking prevents two from claiming the same task.
- **Tools.** `TaskCreate`, `TaskGet`, `TaskList`, `TaskUpdate`.
- **Sizing tip.** Aim for about 5-6 tasks per teammate.

## 8. How teammates message each other

- **Tool.** `SendMessage`, addressed by teammate name. Messages arrive automatically. To reach everyone, send one message per teammate.
- **Names.** The lead names teammates when it spawns them. Name them yourself in your request if you want predictable names.
- **When a teammate stops.** It notifies the lead with its final answer, or with the error if its turn failed.
- **Files:**
  - Mailboxes: `~/.claude/teams/{team-name}/inboxes/{agent-name}.json`
  - Team config: `~/.claude/teams/{team-name}/config.json`. Its `members` array lists the team, and the lead's entry has type `team-lead`. Claude Code manages this file and deletes it when the lead exits normally. **Don't edit it by hand.**
  - Task list: `~/.claude/tasks/{team-name}/`. It's kept after the session ends, for as long as `cleanupPeriodDays` allows.
  - The team name is `session-` plus the first 8 characters of the session ID. There is no project-level team config file.
- **What teammates load.** The same project context as a normal session: CLAUDE.md, MCP servers and skills. They get the spawn prompt, but **not** the lead's conversation history.

## 9. Plan approval

- **Planning first.** A teammate spawned while the lead is in plan mode plans first, then sends the lead a plan-approval request.
- **Automatic approval.** If you haven't changed that teammate's permission mode, Claude Code approves the plan automatically. The teammate then works in the lead's mode, or Manual if the lead is in plan mode.
- **Lead review.** If you switch a running teammate into plan mode with Shift+Tab, the lead reviews the plan and either approves it or sends it back.

## 10. Permissions

- **Starting mode.** Teammates start in the lead's permission mode; you can't set a different mode per teammate at spawn. If the lead is in `dontAsk`, teammates start in Manual.
- **Lead in `acceptEdits`, `auto` or `bypassPermissions`.** In-process teammates follow the lead's mode even if switched to Manual. To make them ask, switch the lead to Manual too.
- **Where prompts appear.** Permission prompts from teammates show up in the **lead** session. A message from another agent can never answer a prompt for you.
- **Command-line flags:**
  - In-process teammates follow the lead's allow and deny rules and its `--allowedTools`, `--disallowedTools` and `--tools`.
  - Split-pane teammates get `--disallowedTools` and `--tools`, but not `--allowedTools`, so pre-approve tools in settings instead.
- **Auto mode.** Messages between agents are checked, and approval claims passed along by another agent are treated as untrusted.
- **Fewer prompts.** Pre-approve common commands in permission settings before spawning a team.

## 11. Reusing agent definitions as teammate roles

```text
Spawn a teammate using the security-reviewer agent type to audit the auth module.
```

Subagent definitions in `.claude/agents/` can be used as teammate roles. What carries over:

- **`tools`**: limits the teammate's tools.
- **`model`**: used if the spawn prompt doesn't name a model.
- **`disallowedTools`, `effort` and `autoCompactWindow`**: in-process teammates only.
- **The definition's body**:
  - In-process teammates get it added to the default system prompt.
  - Split-pane teammates use it instead of the default prompt.
- **`skills`**: never applied.
- **`mcpServers`**: split-pane teammates only.

`SendMessage` and the Task tools are always available.

## 12. Choosing a model

A teammate's model comes from the first of these that applies:
1. The model named in the spawn prompt.
2. The agent definition's `model`.
3. `CLAUDE_CODE_SUBAGENT_MODEL`.
4. The lead's model.

`CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` makes the environment variable take priority. `teammateDefaultModel` has been removed and is ignored.

## 13. Hooks

| Hook | Runs when | Exit code 2 |
|---|---|---|
| `TeammateIdle` | A teammate is about to go idle | Sends feedback and keeps the teammate working |
| `TaskCreated` | A task is being created | Blocks it and sends feedback |
| `TaskCompleted` | A task is being marked complete | Blocks it and sends feedback |

## 14. Shutdown and cleanup

- **Stopping a teammate.** Ask it by name to shut down.
- **Teammates left running in tmux.** If teammates keep running in tmux after the lead exits, their session is named `claude-swarm`:
  - List the sockets with `ls "${TMUX_TMPDIR:-/tmp}/tmux-$(id -u)/"` and look for `claude-swarm-<lead-pid>`.
  - Check the lead has exited with `ps -p <lead-pid>`.
  - End the session with `tmux -L claude-swarm-<lead-pid> kill-session -t claude-swarm`.

## 15. Cost

- **Tokens.** Teams use far more tokens. Each teammate is its own Claude instance, so cost grows with the number of teammates.
- **Prompt cache.** A teammate's prompt cache lasts 5 minutes. Set `subagentPromptCacheTtl: "1h"` to keep it for an hour, but 1-hour cache writes cost more.
- **When it's worth it.** Use teams for research, review and new features. Use one session for routine changes.

## 16. Best practices

- **Self-contained spawn prompts.** Teammates don't see the lead's history, so give each one the full context it needs.
- **Team size.** Start with 3-5 teammates. Three focused teammates usually beat five scattered ones.
- **Task size.** Make tasks self-contained with a clear result, such as a function, a test file or a review.
- **Separate files.** Give each teammate its own files, because two teammates editing one file overwrite each other.
- **Keep the lead waiting.** If the lead starts doing the work itself, say: `Wait for your teammates to complete their tasks before proceeding`.
- **Stay involved.** Check in and redirect as you go; long unattended runs waste effort.
- **Start small.** Begin with research or review tasks before parallel coding.

Prompt patterns:

```text
Spawn three teammates to review PR #142:
- One focused on security implications
- One checking performance impact
- One validating test coverage
Have them each review and report findings.
```

```text
Users report the app exits after one message instead of staying connected.
Spawn 5 agent teammates to investigate different hypotheses. Have them talk to
each other to try to disprove each other's theories, like a scientific
debate. Update the findings doc with whatever consensus emerges.
```

## 17. Limitations

- **Resuming.** `/resume` and `/rewind` don't bring back in-process teammates. Ask the lead to spawn new ones.
- **Task status lag.** Status can fall behind, for example a teammate forgets to mark a task done. Check the work and nudge the teammate.
- **Slow shutdown.** Teammates finish their current step before stopping.
- **One team per session.** A team can't be shared across sessions.
- **No nested teams.** Teammates can't spawn teammates.
- **Fixed lead.** The lead can't be changed or handed over.
- **No background subagents.** A teammate's own subagents run in the foreground.
- **Split panes need tmux or iTerm2.**

## 18. Troubleshooting

- **No teammates showing:**
  - Check the agent panel below the prompt. Idle rows hide; message the teammate by name to bring it back.
  - The task may not have been big enough for Claude to bother with a team.
  - For split panes, check `which tmux` or the `it2` setup.
- **Got subagents when you wanted a team.** Ask explicitly for an "agent team".
- **Got a team when you wanted subagents.** Set the variable to `"0"`.
- **Too many permission prompts.** Pre-approve commands in settings.
- **A teammate stopped early.** Open it and give more instructions, or spawn a replacement. If the lead ended the team early, tell it to keep going.

## 19. Settings summary

| Name | Where | Purpose |
|---|---|---|
| `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS` | env / settings `env` | `1` on, `0` off |
| `teammateMode` | settings.json | `auto`, `tmux`, `iterm2` |
| `--teammate-mode` | CLI flag | Per-session display mode |
| `CLAUDE_CODE_SUBAGENT_MODEL` | env | Default teammate/subagent model |
| `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` | env | `1` makes the above take priority |
| `subagentPromptCacheTtl` | settings | `1h` for an hour-long teammate cache |
| `cleanupPeriodDays` | settings | How long task lists are kept |

## 20. Cloud sessions (claude.ai/code)

- **Off by default.** Turn teams on by adding `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` to the cloud environment's environment variables, or by committing it in the repo's `.claude/settings.json` as this repo does.
- **Repo subagent definitions.** Subagents in the repo's `.claude/agents/` load automatically.
- **`/config` in the browser.** It opens Settings > Code. To change a setting for a cloud session, use the environment's variables.
