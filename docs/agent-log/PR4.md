# PR4 — add llm module, agent runtime and prioritization agent

Raw material for `AGENT_LOG.md`.

Oleksandr's chat quotes that were in Russian or mixed Russian and Ukrainian are translated into Ukrainian.

## Who did what

PR: https://github.com/ouvarov/devlog/pull/4

| Role | Agent | What |
|---|---|---|
| Tech lead | main session as tech lead (`harness-build` process) | Task and 10 criteria in `task.md`, check, runs on real Gemini, the prompt fix at Oleksandr's request, this log |
| Developer | `backend-developer` (Opus) | LLM module, agent runtime, prioritization agent, tests, 9 commits |
| Reviewer | `nest-pr-reviewer` | Review from a clean context, checked the AI SDK against the installed package |

Oleksandr: «змержив, давай PR4» (merged, let's do PR4). Oleksandr created the Gemini key himself in AI Studio and put it in `.env`; the tech lead checked it with one request to the model without printing the value.

## The agent's first output is kept

- First output: `c0da3bc add llm module, agent runtime and prioritization agent, first draft before checks`.
- After it 5 fixes by the developer, 3 fixes after the review and one prompt fix, each in its own commit.

## Tech lead's prompts to the developer (verbatim, local paths shortened)

Task:

```
Task: PR4 of DevLog, "add llm module, agent runtime and prioritization agent".

Repo: ...\devlog (ouvarov/devlog), branch `prioritize-agent` is checked out, based on main with PR3 merged. Commit locally, do not push.

Read first:
1. ...\prioritize-agent\task.md — scope, rules and acceptance criteria. This is the contract.
2. ...\holywater-devlog\DESIGN.md — sections "API", "LLM module", "Agents" (A only), "Tests", "Risks". "Decisions by Oleksandr" and "Changes after adversarial review" override earlier text: google + mock only, no Groq; 503 LLM_NOT_CONFIGURED without a key; pre-recorded mock; stoppedBy = submitted | step-limit | error | skipped.
3. ...\holywater-devlog\research\tech-research.md §1–3: AI SDK v7 (ai@7, ESM, Node 22+). Your memory is probably about v4/v5. v7 names: isStepCount (not stepCountIs, not maxSteps), instructions (not system), inputSchema (not parameters), onStepEnd, result.finalStep, MockLanguageModelV4 from ai/test, createGoogle from @ai-sdk/google. generateObject is deprecated. Default stopWhen of generateText is one step. Check every name against the installed type definitions in node_modules after you install, not against memory or the research.
4. The existing code from PR1–PR2: apps/api/src (config/env.schema.ts, tasks module, error filter, validation pipe, e2e setup), packages/shared/src. Follow its patterns.

Load the skills `code-style-backend` and `nest-architecture-review`; follow the first and avoid what the second would flag. Also load `nest-correctness-review` for the async agent loop, timeouts and error mapping.

Evidence of the AI process: the first commit is the code as you first wrote it, before lint, typecheck or tests, even if it is broken. Every fix after that goes in its own commit. Say the sha of that first commit in your report. The agent instructions (system prompt) are a draft that Oleksandr will edit: keep them in their own file and commit your draft as is.

Notes:
- Install with exact versions (the repo pins them), and check the installed versions of ai and @ai-sdk/google against the research.
- No real Gemini calls: there is no key on this machine. The tech lead runs criterion 9 later. Every test runs on the mock.
- ARC-1 and the submit-validates-in-execute design are in task.md; if the installed SDK makes one of them awkward, say so and what you did instead, do not silently change the design.
- The laptop has little RAM (under 3 GB free): one heavy command at a time, no dev servers left running.
- Commits: short, lowercase, verb first, no prefix, no Co-Authored-By or any Claude attribution.
- Do not touch docs/agent-log (the tech lead writes it).

In your report: commits, checks and their result, how each acceptance criterion is covered, the design choices you made (ARC-1 shape, how the stop condition knows a submit was accepted, mock design), and every place where your first attempt was wrong (an SDK API that did not exist or was renamed, a failing test, a wrong assumption) and what fixed it. These go into the project's AGENT_LOG, so be specific and honest.
```

Fixes after the review:

```
PR4 review came back APPROVE with 7 MINORs. Please fix three of them, one commit each, and do not push.

1. COR-1 (classify-llm-error.ts): if the 25 s budget runs out during the retry back-off, `delay()` rejects with a DOMException named `AbortError` instead of `TimeoutError`, so the run is labelled `llm-error`. The runtime passes no outside signal, so treat `AbortError` as a timeout as well. Add a test.
2. COR-2 (run-tool-agent.ts): on the forced last step (`toolChoice: 'required'`), a reply with text or with no tool call makes v7 throw `ToolChoiceViolationError` (ai/dist/index.js around 2092). The run is then reported as `error` + `llm-error`. Map that error to `step-limit` + `invalid-output`, and keep the trace. Add a test that uses a mock last step which answers with text only. Check the error class name and its export in the installed package.
3. TST-1 (to-trace.ts:50): no test covers a submit whose input fails the tool's inputSchema, for example a string `taskId`, which is the most likely real Gemini failure. Add a test where removing `outcome.isError ||` turns it red: the rejected attempt must be in the trace with `isRejectedSubmit: true`, and the run goes on.

Do not touch prioritize.instructions.ts: Oleksandr edits the prompt himself (ORC-1 and ORC-2 go to him). Do not touch docs/agent-log. Run lint, typecheck, test and format:check. No attribution, no servers left running. In your report, list the commits, the checks and anything that went wrong on the first try.
```

## Developer's decisions

- **ARC-1 from the PR2 review.** The agents read through `TasksReader`, exported from `TasksModule`, and have no access to any write method. So the rule "agents only read" is held by the DI graph. A missing id is a normal tool result (`{ error: 'Task 42 not found' }`), not a 404.
- **Check in submit.** `submit_plan.execute` checks the plan with the schema and the rules (ids exist, not done, no duplicates) and returns `{ accepted: true }` or `{ accepted: false, errors }`. The loop stops only on an accepted plan, and the acceptance flag comes from our code, not the model.
- **Mock.** The answers are pre-recorded, the step is defined by the number of assistant answers in the prompt. The last step takes the ids from the `list_tasks` result, so the mock works on any data.

## Where the agent was wrong on the first try

The agent checked the AI SDK v7 API against the installed `.d.ts` before writing code, so typecheck passed the first time, and there were no renamed or made-up functions. All 43 new tests also passed on the first run. The agent decided this was suspicious and broke the code on purpose:
- `isStepCount(1)`: 12 tests fail;
- without the accepted-submit condition: 2;
- without `prepareStep`: 1;
- `maxRetries: 0`: 1.

| What happened | How it was noticed | What was fixed |
|---|---|---|
| Unused variable in a rest-omit | ESLint | `bf1dd63` |
| `reject` with a non-Error in the timeout test | ESLint | `502ce9a` |
| Unused body parameter, needed only so the pipe rejects extra fields | ESLint | `6c344d9`: `argsIgnorePattern: '^_'`. The tech lead accepted it |
| 12 files not formatted | Prettier | `e62b38e` |
| The mock model id set twice | The agent itself | `3318068` |
| A timeout during the pause before a retry was labelled `llm-error`, because the SDK throws `AbortError`, not `TimeoutError` | Review | `165f70d` |
| If the model answers with text on the last step, the SDK throws `ToolChoiceViolationError`, and the run was labelled as an LLM error, not as the step limit | Review | `be5f008` |

## Where the tech lead was wrong

| What happened | How it was noticed | What was fixed |
|---|---|---|
| The tech lead asked for a test of a submit with a string `taskId` and said it would turn red without `outcome.isError \|\|`. In fact it stayed green: for such a call the SDK puts an error string in the result, and it is "not accepted" anyway | The developer checked it with a mutation | The developer kept this test and added another one, with an `execute` that throws. That one turns red on the mutation (`16fd200`) |
| The tech lead promised not to touch the prompt, because Oleksandr edits it. Oleksandr answered: «а сам поправити файл що, не можеш» (can't you fix the file yourself) | Oleksandr | The tech lead made the prompt fix, see below |

## The agent's prompt: draft and fix

The developer wrote the draft (`c0da3bc`). The review found two problems, the tech lead fixed both at Oleksandr's request (`fc113b7`):

```diff
-- When you are ready, call submit_plan exactly once with:
+- When you are ready, call submit_plan with:
```

«Exactly once» contradicted the line below ("If submit_plan answers with accepted: false, read the errors, fix the plan and call submit_plan again."), and self-correction relies on that line.

```diff
-Write the reasons and the summary in the language the tasks are written in.
+Write the reasons and the summary in the language most task titles use. If no language clearly dominates, write in English.
```

On a mixed list the rule was ambiguous. The first Gemini run wrote everything in Ukrainian, although 12 of the 14 seed tasks are in English, most likely because the first task in the list is Ukrainian.

## Runs on real Gemini

Model `gemini-3.5-flash-lite`, free tier, seed data, `POST /agents/prioritize`.

| Run | Prompt | Result |
|---|---|---|
| 1 | draft | 200 in 2.9 s, 3 steps `list_tasks` → `get_task(7)` → `submit_plan`, plan accepted on the first try, 4013 / 218 tokens. Reasons and summary in Ukrainian |
| 2 | after the fix | 200 in 2.8 s, the same 3 steps, plan accepted on the first try. Reasons and summary in English |

In both runs the model called `get_task` for the parent task 7 with an open subtask and put subtask 14 in focus, not the parent. That is exactly what the rule in the prompt asks for.

Focus in run 2: 12 and 1 (in progress, high), 14 (open subtask of an in-progress task), 2 (fresh high), 5 (medium waiting 15 days).

## What the review found

| Review | Head | Verdict | Finding | What was done |
|---|---|---|---|---|
| `nest-pr-reviewer` | 3318068 | APPROVE, 7 MINOR | COR-1: timeout during the pause → `llm-error` | Fixed |
| | | | COR-2: text on the last step → `llm-error` | Fixed |
| | | | TST-1: no test for a submit with wrong types | Added |
| | | | ORC-1: language for a mixed list | Prompt fix |
| | | | ORC-2: «exactly once» against «call again» | Prompt fix |
| | | | COR-3: the mock keeps the call history | Accepted: demo only |
| | | | ORC-3: the check sees up to 500 open tasks | Accepted: cold path |

Answers to the developer's open questions (tech lead, the reviewer agreed):
- `argsIgnorePattern` stays;
- text without submit gives `error` + `invalid-output`;
- `parentId` in the rows stays, because Gemini used it;
- a skipped run (`skipped`) has `source: 'fallback'` without a reason, so the panel in PR5 checks `skipped` first. Recorded in the design.

## Tech lead's check

- After each round it ran `lint`, `typecheck` and `test` locally: first 3 + 101 + 34, then 3 + 107 + 34. All green.
- Read `run-tool-agent.ts`, `prioritize.agent.ts` and the prompt draft.
- Two runs on real Gemini, described above.

## Not checked

- `nest start --watch` mode with the agents.
- A real 429 from Gemini: checked only on the mock.
