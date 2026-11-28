# PR7 — add readme skeleton and run notes

Raw material for `AGENT_LOG.md`.

## Who did what

| Role | Agent | What |
|---|---|---|
| Tech lead | main session as tech lead (`harness-build` process) | Task with 12 README sections and 6 criteria, fact check, case (b), this log |
| Developer | `developer` (Opus) | README and comments in `.env.example`, 8 commits |
| Reviewer | `generic-pr-reviewer` | Review from a clean context |

Oleksandr: «дон» (done; PR6 merged). The section «Рішення і компроміси» (Decisions and trade-offs) and `AGENT_LOG.md` are written by Oleksandr without AI: the README has only the heading and a comment.

The README language is Ukrainian (the tech lead's decision: the task, the required section and the logs are in Ukrainian). Commands, paths and variable names are as in the code.

## The agent's first output is kept

- First output: `7028ed7 add readme skeleton and run notes, first draft before checks`.
- After it 7 commits by the developer: 5 fixes, comments in `.env.example` and case (b).

## Tech lead's prompt to the developer (verbatim, local paths shortened)

```
Task: PR7 of DevLog, "add readme skeleton and run notes". Docs only.

Repo: ...\devlog (ouvarov/devlog), branch `readme` is checked out, based on main with PR6 merged. Commit locally, do not push.

Read first:
1. ...\readme\task.md — the sections README must have and the acceptance criteria. This is the contract.
2. ...\holywater-devlog\BRIEF.md ("Task in short": what the graders want in README) and DESIGN.md ("Risks", "Decisions by Oleksandr", "Changes after adversarial review", PR7 criterion).
3. The code you describe: root package.json and scripts/, .env.example, apps/api/src (config/env.schema.ts, db module, llm, agents/runtime, agents/prioritize, agents/decompose, tasks/tasks.reader.ts), apps/web/src/config/api.ts, packages/shared/src. Every number in README (step limits, timeouts, limits, formula, ports, defaults) comes from the code, not from the design: where they differ, the code wins, and tell me.
4. docs/agent-log/PR1.md … PR6.md: the real wrong results of the model and the run notes.

README is in Ukrainian; code identifiers, commands, env names and paths stay as they are. Plain, short sentences, no marketing. Facts only: if you cannot confirm something from the code or the logs, leave it out and list it in the report.

The section "Рішення і компроміси" is written by Oleksandr without AI: add only the heading and the comment line from task.md, nothing else. Do not create AGENT_LOG.md.

Evidence of the AI process: the first commit is README as you first wrote it, before you check it against the code. Every correction after that goes in its own commit. Say the sha of that first commit in your report.

Notes:
- Check the commands you document: run `npm run lint`, `npm run format:check`, and start `npm run dev` once only if you need to confirm ports or first-start behaviour (stop it after; never print or change .env, it holds a real key). Low RAM: one heavy command at a time.
- Do not change code. If README needs a code change to be true, say so in the report instead.
- Commits: short, lowercase, verb first, no prefix, no Co-Authored-By or any Claude attribution.
- Do not touch docs/agent-log.

In your report: commits, what you checked and how, every place where the design and the code disagree, every fact you left out because you could not confirm it, and every place where your first draft was wrong and what fixed it. These go into the project's AGENT_LOG, so be specific and honest.
```

The tech lead's second message (about case b):

```
Case (b) is real; it was a reviewer note, not written into the PR logs. Source: the tech lead's saved response of Gemini run 2 in PR4 (after the prompt fix), `POST /agents/prioritize` on the seed data. Focus item for task 14 ("Switch the upload endpoint to signed URLs", a todo subtask of task 7 "Migrate user avatars to object storage", which is in-progress with one open subtask) had the reason, verbatim: "In-progress task with an open subtask (task 14). Prefer concrete subtasks over parents." The choice of 14 was right (the prompt's rule), but the reason describes the parent 7, not 14: 14 is not in progress and has no subtasks. It passed validation because reasons are free text (only length is checked). Add it to section 8 as case (b), naming PR4 run 2 as the source, with what the product does about it (reasons are advice shown next to a link to the real task with its real status and priority badges, so the user sees the mismatch; nothing is written). One commit, do not push. Then reply with the sha.
```

## Where the agent was wrong on the first try

The developer read the code and the logs before the draft, so the first commit was already based on them. A separate pass checked every statement against the code and found:

| What happened | How it was noticed | What was fixed |
|---|---|---|
| It wrote that all mock answers start with «Mock» and that the mock badge is yellow. The decomposition questions in the mock have no «Mock», and the code sets no colour, only `tone="warning"` | Check against `decompose-mock-script.ts` and the component | `f29f345` |
| «Інший провайдер — один файл» (another provider is one file). In fact a package, a branch in `llm-connection.ts`, a value in `LLM_PROVIDERS` and a key variable | Check against the code | `ffe4ff3` |
| It added a step to the AI Studio instructions that it could not check | Itself | `ffe4ff3`: kept only Get API key |
| «Кнопки агентів неактивні» (the agent buttons are disabled; in fact only Run and Break down), «SDK повторює 1 раз» (the SDK retries once; in fact at most once); the «Skip questions» and «Create N subtasks» buttons were missing | Check against the components | `e308d07` |
| It wrote that both agents mark the task text as data both in the instructions and in the prompt. Prioritization does it only in the instructions | Check against the code | `1159fc0` |
| Paths to the logs as plain text | Itself | `a151fe3`: links |

One more commit: comments for `WEB_ORIGIN` and `NEXT_PUBLIC_API_URL` in `.env.example` (`843860f`).

## What was not made up

Case (b), "the reason for subtask 14 describes the parent", was not in the PR logs: it was a PR4 reviewer note that did not get into the log. The developer did not make it up, left it out of the README and asked. The tech lead checked it against the saved Gemini response from run 2 in PR4 and sent the verbatim reason. Added in `7990ada`.

The developer also marked as unchecked, explicitly: whether `nest start --watch` restarts the API after `packages/shared` is rebuilt; a real 429 from Gemini; the exact AI Studio interface.

## Where the design and the code differ (README describes the code)

- After the loop only the zod schema is checked again; the database checks are only inside the `execute` of the final tool. The design says «safeParse і перевірки по базі ще раз» (safeParse and the database checks once more).
- Another provider is not "one file", but at least three files and a package.
- Health is `http://localhost:4000/health`, not `/api/health`: the Next proxy was removed.
- B has no `get_task`: the task goes into the prompt (a decision after the adversarial review).
- `list_tasks` in A also returns open subtasks; the fallback puts the rest in `later` and on equal scores sorts by age, then by id; search is limited to 8 words.

## What the review found

| Review | Head | Verdict | Finding | What was done |
|---|---|---|---|---|
| `generic-pr-reviewer` | 6920349 | APPROVE, 5 MINOR | The stop reasons miss "the model answered with text without a tool" | Added (tech lead) |
| | | | Case (b) cannot be traced to a source in the repository | A link to this log from the README (tech lead) |
| | | | Here it said «7 комітів-виправлень» (7 fix commits), in fact 5 fixes and 2 additions | Fixed (tech lead) |
| | | | The heading «Справжнє розгалуження» (Real branching) sounds like marketing | «Розгалуження: питати чи пропонувати» (Branching: ask or propose) (tech lead) |
| | | | `format:check` does not look at `.md`: `*.md` is in `.prettierignore` | Accepted as is: `.md` files are excluded from Prettier by the repository settings since PR1, and no log is formatted either. The tech lead ran Prettier without the ignore file: it would reformat all `.md` files, not only the README, so the README was not touched separately |

The reviewer checked every README fact against the code and found none false; the quote in case (b) matches the saved response verbatim. The tech lead made the five small fixes itself, without the developer: they are one-line text fixes.

## Tech lead's check

- Read the whole README.
- Checked that the files it links to exist (`docs/agent-log/PR0-research.md` … `PR6.md`, `.nvmrc`).
- `npm run lint` green; only `README.md` and `.env.example` changed.
- The link to `AGENT_LOG.md` leads nowhere for now: Oleksandr writes the file.

## Not checked

- Whether `nest start --watch` sees the `packages/shared` rebuild.
- A real 429 from Gemini.
- The developer did not run `npm run dev`: the ports and the first start are taken from the code. The tech lead ran `npm run dev` in PR5 and PR6, the ports 3000 and 4000 and the 14 seed tasks after `db:reset` match.
