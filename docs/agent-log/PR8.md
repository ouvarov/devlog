# PR8 — pick the agents' reply language in code

Raw material for `AGENT_LOG.md`.

Oleksandr's chat quotes that were in Russian or mixed Russian and Ukrainian are translated into Ukrainian.

## Who did what

| Role | Agent | What |
|---|---|---|
| Tech lead | main session as tech lead (`harness-build` process) | Task from Oleksandr's decisions, verify, real Gemini runs, this log |
| Developer | `backend-developer` (Opus) | Language detector, two prompt builders, tests, README; 6 commits |
| Reviewer | `nest-pr-reviewer` | Review from a clean context |

## Why this PR exists

The PR4 draft of the prioritize prompt said "in the language the tasks are written in". On the seed (12 of 14 titles English) `gemini-3.5-flash-lite` answered in Ukrainian in the first PR4 run. The fix `fc113b7` ("the language most task titles use") gave English in the second PR4 run and Ukrainian again in PR5. A model judging the language itself is not reliable.

Oleksandr's decisions (2026-11-28, translated into Ukrainian):

- On the PR6 instruction line "Call exactly one of ask_clarification or submit_subtasks, alone in its step.": «так» — keep it.
- On the language: «мова тільки та, якою спілкується юзер» (only the language the user speaks). Asked what signal defines it, he chose "the language of the user's text" over the browser language and "always English".
- Later: «так, ми спілкуємось українською, і якщо людина пише російською — ок, це її вибір, але в доках і т. д. повинна бути англійська мова» — agents reply in the user's language, Russian included; repo docs are English. The docs translation is the next PR.

So the code decides the language from the user's text, and the prompt names it.

## Tech lead's prompt to the developer (verbatim, local paths shortened)

```
Task: PR8 of DevLog, "pick the agents' reply language in code".

Repo: ...\devlog (ouvarov/devlog), branch `agent-language` is checked out from main (db57909, PR7 merged). Commit locally, do not push.

Read first:
1. ...\agent-language\task.md — the contract (scope, decisions by Oleksandr, acceptance criteria).
2. The code you change: apps/api/src/agents/prioritize (prioritize.agent.ts buildPrompt, prioritize.instructions.ts), apps/api/src/agents/decompose (decompose-prompt.ts, decompose-prompt.spec.ts, decompose.instructions.ts, decompose.agent.ts), apps/api/src/agents/runtime.
3. README.md sections 7 and 8 (the language rule and wrong-result case (a)).

What to build, in short:
- Pure helper detectTextLanguage(texts) → 'English' | 'Ukrainian' | 'Russian', rules exactly as in task.md, with unit tests (English, Ukrainian, Russian, the seed-like mix with English majority, tie, empty / no letters).
- Prioritize: language from the titles of the open tasks the agent already loads (openTasks in run()); buildPrompt gets one more line "Write the reasons and the summary in <Language>." Remove the old language line from PRIORITIZE_INSTRUCTIONS.
- Decompose: language from task title + description + clarification answers (when present). buildDecomposePrompt gets "Write questions, titles, descriptions and assumptions in <Language>." Remove the old language line from DECOMPOSE_INSTRUCTIONS. Keep the line "Call exactly one of ask_clarification or submit_subtasks, alone in its step." (Oleksandr's decision).
- Tests for both prompt builders: the right sentence for an English and a Ukrainian input; for decompose also that Ukrainian answers on an English task can switch it.
- README: section 7 where it describes the language rule, and section 8 case (a): one line that PR8 moved the choice into code. Ukrainian, plain, facts only.
- No change to tools, validation, fallback, mock scripts.

Use the code-style-backend skill. Almost no comments.

Checks before you report: npm run lint, npm run typecheck, npm run test, npm run format:check (one heavy command at a time, low RAM). Do not run the app or call Gemini: the tech lead does real runs. Never print or change .env.

Evidence of the AI process: commit your first working version as its own commit, then every correction separately.
Commits: short, lowercase, verb first, no prefix, no Co-Authored-By or any Claude attribution.
Do not touch docs/agent-log.

Report: commits, test names, checks output summary, any place where the task and the code disagree, and anything you were unsure about.
```

The rule, from task.md: count Latin vs Cyrillic letters; Cyrillic wins only with a strict majority; then Ukrainian if і ї є ґ appear, Russian if ы э ъ ё appear and no Ukrainian letters, otherwise Ukrainian; tie or no letters → English.

## What came back

- `e16971e` first working version: `detectTextLanguage` in `apps/api/src/agents/runtime/detect-text-language.ts`, `buildPrioritizePrompt` moved out of the agent into `prioritize-prompt.ts` (it was private and untestable), the language line in both prompts, old lines removed from both instruction files.
- `f86db21` README: the rule in section 7, one line in case (a).
- The developer flagged one difference from the task: task.md said "the rows list_tasks returns" (capped at 50), but the prompt said "openTasks in run()" (limit 500). It followed the prompt. They differ only above 50 open tasks. Accepted: the language should follow all open tasks.
- It ran its own mutation (`>` → `>=`): the tie and no-letters tests went red.

## Tech lead verify

- Read the diff. `description` is `z.string()`, so no null reaches the detector.
- lint, typecheck, test (api 169, web 134) green.

## Real Gemini runs (`gemini-3.5-flash-lite`, all 200, accepted on the first submit)

| Run | Input | Result |
|---|---|---|
| prioritize ×3 | seed, 12 of 14 titles English, a Ukrainian title among the first | English all three times (PR4 run 1 and PR5 gave Ukrainian on the same data) |
| decompose task 12 | «Розібратися з повільними запитами в дашборді», no questions | 5 subtasks and assumptions in Ukrainian |
| decompose task 4 | "Make onboarding better", may ask | 2 clarifying questions in English |
| same, answered | answers in Ukrainian (170 Cyrillic letters against 42 Latin in the task title and description) | 3 subtasks and assumptions in Ukrainian: the answers outweighed the task |
| decompose task 5 | "Add rate limiting to the public API", no questions | 4 subtasks in English |

Not run on the real model: Russian input (unit tests only).

## What the review found

| Review | Head | Verdict | Finding | What was done |
|---|---|---|---|---|
| `nest-pr-reviewer` | f86db21 | APPROVE, 3 MINOR, 5 NOTE | Decompose tests did not prove which texts count: counting the questions too, or dropping the description, stayed green | `a7e7806`: long English questions so only excluding them lets the answers win; a new test with a short English title and a long Ukrainian description |
| | | | The prioritize English-majority test put the Ukrainian title last, so "only the first title counts" passed — the PR4/PR5 failure shape | `455de10`: Ukrainian title first |
| | | | Capital marker letters untested | `1eb86b0`: `it.each` with 8 capital rows |
| | | | NOTE: README «російська, якщо є лише ы, э, ъ або ё» reads as "only these letters" | `9614c5e`: «якщо є ы, э, ъ або ё і немає українських» |
| | | | NOTE: 500 vs 50 rows | Accepted (above) |
| | | | NOTE: Russian text without ы/э/ъ/ё is labelled Ukrainian; a Ukrainian title with a long English description goes English | Accepted: that is the decided rule, README describes it |
| | | | NOTE: `\p{Script=Cyrillic}` also matches a few non-letter signs | Accepted: negligible |
| | | | NOTE: Gemini results only in task.md and the PR body | This log |

Every mutation the reviewer named was run by the developer after the fix and turned the tests red, then reverted:

| Mutation | Red test |
|---|---|
| count `clarification.questions` too | the switch test |
| drop `task.description` | 'counts the description along with the title' |
| count only the first title | 'asks for English when most titles are English' |
| remove ЫЭЪЁ / ІЇЄҐ from the patterns | the 4 Russian / 4 Ukrainian capital rows |

The developer also noticed that removing the capitals from both patterns at once reddens only the Russian rows (no marker defaults to Ukrainian), so each Ukrainian row also carries a Russian marker: the Ukrainian capital must decide.

After the fixes: tech lead ran lint, typecheck, format:check and the api tests (178) — green.

Re-review (`nest-pr-reviewer`, head b561387): APPROVE. It recounted the letters on the new test data with the detector's own regexes and confirmed each mutation flips the result; it checked this log against the saved Gemini responses. Notes: the answers of the task 4 run were not saved with the responses (now saved next to them; the counts above are from that request), lint and format:check had to be rerun on the new head (done), the PR body was stale (updated).
