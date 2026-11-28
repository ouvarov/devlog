# PR6 — add decomposition agent with clarify and confirm

Raw material for `AGENT_LOG.md`.

## Who did what

PR: https://github.com/ouvarov/devlog/pull/6

| Role | Agent | What |
|---|---|---|
| Tech lead | main session as tech lead (`harness-build` process) | Task and 11 criteria in `task.md`, a plan for two developers, check, runs on real Gemini through the API and through the UI, this log |
| API developer | `backend-developer` (Opus) | Decomposition agent, runtime change, search, mock, tests, 9 commits |
| Web developer | `frontend-developer` (Opus) | Decomposition dialog, tests, 15 commits |
| API reviewer | `nest-pr-reviewer` | Review of apps/api and packages/shared |
| Web reviewer | `frontend-pr-reviewer` | Review of apps/web |

Oleksandr: «змержив, давай PR6» (merged, let's do PR6). The tech lead showed the plan (one PR, two developers one after the other because of low memory), Oleksandr: «все ок» (all ok).

## The agents' first output is kept

- API: `aa95d1e add decomposition agent with clarify and confirm, first draft before checks`.
- Web: `cc6006f add decompose dialog with clarify and confirm, first draft before checks`.
- After them each fix in its own commit: 4 + 7 fixes by the developers, 4 + 7 fixes after the review.

## Tech lead's prompts to the developers (verbatim, local paths shortened)

API developer:

```
Task: PR6 of DevLog, part 1 of 2 (API): "add decomposition agent with clarify and confirm".

Repo: ...\devlog (ouvarov/devlog), branch `decompose-agent` is checked out, based on main with PR5 merged. Commit locally, do not push. Part 2 (web) is done by another developer after you, on the same branch.

Read first:
1. ...\decompose-agent\task.md — "Part 1 — API" and the acceptance criteria (yours: 1, 3–9, 11 on the API side). This is the contract.
2. ...\holywater-devlog\DESIGN.md — "API", "Agents" (B Decompose, DOM-1 note), "Decisions by Oleksandr" and "Changes after adversarial review" (they override earlier text: contract #3, B context #14, status in items #6, no fallback for B).
3. The PR4 code you extend: apps/api/src/agents (runtime, prioritize), apps/api/src/llm (mock), apps/api/src/tasks (TasksReader), packages/shared/src/agent.ts and api-error.ts, and docs/agent-log/PR4.md for what went wrong last time. Follow its patterns. AI SDK is v7 (ai@7): check every name against the installed type definitions, not memory.

Load the skills `code-style-backend` and `nest-architecture-review`; follow the first and avoid what the second would flag. Also load `nest-correctness-review` for the runtime change and `nest-security-review` for the ILIKE search.

Evidence of the AI process: the first commit is the code as you first wrote it, before lint, typecheck or tests, even if it is broken. Every fix after that goes in its own commit. Say the sha of that first commit in your report. The agent instructions (system prompt) are a draft that Oleksandr may edit: keep them in their own file.

Notes:
- The runtime change from one submit tool to several terminal tools must keep every PR4 test green; run them before and after.
- No real Gemini calls: the tech lead runs criterion 10. Tests run on the mock. If you start the API by hand, use LLM_PROVIDER=mock and stop it before you finish; never print or change .env.
- The laptop has little RAM (under 3 GB free): one heavy command at a time, no servers left running.
- Commits: short, lowercase, verb first, no prefix, no Co-Authored-By or any Claude attribution.
- Do not touch apps/web or docs/agent-log.

In your report: commits, checks and their result, how each of your criteria is covered, the design choices (terminal tools in the runtime, how the mock picks a script, the search escaping), anything part 2 must know about the API shape, and every place where your first attempt was wrong and what fixed it. These go into the project's AGENT_LOG, so be specific and honest.
```

Web developer:

```
Task: PR6 of DevLog, part 2 of 2 (web): "add decomposition agent with clarify and confirm".

Repo: ...\devlog (ouvarov/devlog), branch `decompose-agent` is checked out. Part 1 (API) is committed on it (aa95d1e..caabad0). Commit locally on top, do not push.

Read first:
1. ...\decompose-agent\task.md — "Part 2 — Web", the acceptance criteria (yours: 1–4 in the browser, 11) and the decisions at the end. This is the contract.
2. The API as built in part 1: packages/shared/src/decompose.ts (use DecomposeRequestSchema / DecomposeResponseSchema and the exported limits, do not redefine them), apps/api/src/agents/decompose, apps/api/src/agents/decompose/decompose.e2e.spec.ts for real responses. API facts from the part 1 developer:
   - Never send `skipClarification` together with `clarification`, not even as false: leave the key out. Send the questions back exactly as received, one trimmed non-empty answer each (≤ CLARIFY_ANSWER_MAX_LENGTH).
   - Errors: 400 VALIDATION_FAILED with issues (bad body), 400 BAD_REQUEST without issues (subtask or done task), 404, 422 AGENT_FAILED with `trace` and the reason in `message`, 503 LLM_NOT_CONFIGURED.
   - Create with POST /tasks/batch `{ create: items.map(i => ({ ...i, parentId: taskId })), update: [] }`; the item shape fits CreateTaskSchema.
   - The demo mock (LLM_PROVIDER=mock) answers without clarification with 2 questions, and with answers or skip with a proposal of "Mock part N: <title>" items plus one assumption.
3. DESIGN.md (...\holywater-devlog\DESIGN.md) — "Frontend" (DecomposeDialog), "Decisions by Oleksandr" (every new item shows a status and priority picker before anything is created) and "Changes after adversarial review".
4. The web code from PR3 and PR5: api client (ApiRequestError), Dialog, TaskForm, task page, invalidateTasks, AgentRunning, AgentRunMeta, AgentTrace, useElapsedSeconds, ProviderBadge. Reuse them. docs/agent-log/PR5.md shows what the review found last time (loading vs missing, tests that go red, live region, Retry after 503) — avoid repeating it.
5. apps/web/AGENTS.md: Next 16. Trust installed packages over memory.

Load the skills `code-style-frontend` and `react-solid-review`; follow the first and avoid what the second would flag.

Evidence of the AI process: the first commit is the UI as you first wrote it, before lint, typecheck or the app, even if it is broken. Every fix after that goes in its own commit. Say the sha of that first commit in your report.

Notes:
- Do not change apps/api or packages/shared unless the web cannot work without it; if so, say why in the report and keep it to one separate commit.
- Check by hand with the API on LLM_PROVIDER=mock and the web (npm run dev from the root). For criterion 4 by hand use LLM_PROVIDER=google with an obviously invalid key on the command line (never print or change .env, which holds a real key). `npm run db:reset` restores the seed after you create subtasks. Stop every dev server before you finish.
- Tests without new dependencies: pure helpers (state machine reducer, building the batch from ticked and edited items, error to view mapping) and renderToStaticMarkup for the dialog states; each test should go red if its line breaks — check a few by mutation.
- No real Gemini calls from you; the tech lead runs them through the UI afterwards.
- The laptop has little RAM: one heavy command at a time, no servers left running.
- Commits: short, lowercase, verb first, no prefix, no Co-Authored-By or any Claude attribution.
- Do not touch docs/agent-log.

In your report: commits, checks and their result, how you checked each criterion (by hand or by test), and every place where your first attempt was wrong and what fixed it. These go into the project's AGENT_LOG, so be specific and honest. Finish the report even if a check fails.
```

Fixes after the API review:

```
PR6 API review came back APPROVE with 3 MINORs and a test gap; please fix all four, one commit each, on top of the current head of `decompose-agent` (1dec5f8, pushed; the web part is committed on top of yours — do not touch apps/web). Do not push.

1. COR-1 (run-tool-agent.ts ~50): if one step has two accepted terminal calls (ask_clarification and submit_subtasks in parallel), the result order decides clarify vs proposal. Pick deterministically by the order of `terminalToolNames` (decompose passes submit_subtasks first? decide the priority and say why), and add one line to the decompose instructions: call exactly one of ask_clarification or submit_subtasks, alone in its step. Test with a mock step that makes both calls.
2. ARC-1 (decompose-tools.ts ~72-79): `createDecomposeTools` returns `ToolSet`, so the terminal names can drift from the tools without a type error. Return `{ tools, terminalToolNames }` from one function (names taken from what it adds), or restore a concrete return type so `keyof TOOLS` checks again.
3. TST-1: add an e2e case without a key and with an unknown taskId that expects 503 (pins 503 before 404). Check by moving requireConfiguredLlm after the task lookup that it goes red.
4. TST-2: a decompose test for the timeout failure (422 with the timeout message).

Run lint, typecheck, test and format:check. No servers left running. No attribution. Report: commits, checks, mutation results, anything that went wrong on the first try. Finish the report even if a check fails.
```

Fixes after the web review:

```
PR6 web review came back APPROVE after W1; please fix the items below, one commit each, on top of the current head of `decompose-agent` (API review fixes are committed after your work, up to 1740c31 — do not touch apps/api or packages/shared). Do not push.

1. W1 MAJOR (DecomposeClarify.tsx ~36-39, 52-62, 72-76): an empty answer + Continue gives per-field errors only linked by aria-describedby, no role=alert, and focus stays on Continue, so assistive tech hears nothing. Move focus to the first aria-invalid field and/or add a summary alert like MARKED_ITEMS_MESSAGE in the proposal. Render test.
2. W2 + W3, one mechanism: autoFocus works only because the idle phase has none (PR3 broke because the content mounted before showModal). Replace the per-phase autoFocus with one effect in DecomposeView keyed on state.phase that focuses a tabIndex=-1 phase heading or container (screen readers read it), keeping a specific control focus for done (Close) and error (Try again, or Close when not retryable). It must also fix W3: after a failed batch (`<fieldset disabled={isCreating}>` in DecomposeProposal.tsx ~41) focus drops to body — focus the alert or the first marked item on create-failed. Do not focus anything on the first phase at open (showModal does it). Check by keyboard in the browser that focus lands where you say in every phase.
3. W4 (Dialog.tsx 17-20, DecomposeDialog.tsx 24-27, useDecompose.ts 88-92): Esc during `creating` resets while the batch still writes; reopening and running again can create a second set. Ignore close while phase === 'creating' (Esc and the close path). Test on the pure logic.
4. W5: no test goes red if the hook's abort / `signal.aborted` guard is removed, or if useCreateTasksBatch's onSuccess invalidation is removed. Extract the session logic (start, abort on close, ignore late answer) into a pure or plain-TS unit and test it with a deferred promise; test the batch mutation options' onSuccess invalidates tasks with a bare QueryClient (see invalidateTasks.spec.ts / invalidateAgents.spec.ts). Check both by mutation.
5. W6 (DecomposeProposalItem.module.scss 10-14): `.excluded { opacity: .7 }` drops the muted text below 4.5:1. Mark the excluded state without opacity (e.g. border/background and a text label), keep contrast.
6. W8 (DecomposeDialog.tsx:10): move `getMaxSteps` from utils/prioritizePlan to a neutral util (e.g. utils/agents.ts) and update both imports and its test.
W7 (SCSS duplication) is accepted as is; do not change it.

Run lint, typecheck, test and format:check, and the browser check on LLM_PROVIDER=mock for the focus changes (stop servers, db:reset after). No attribution. Report: commits, checks, mutation results, what went wrong on the first try. Finish the report even if a check fails.
```

## Developers' decisions

- **Several final tools.** The runtime takes a list `terminalToolNames` instead of one submit. It stops on an accepted call from this list; if several are accepted in one step, the list order decides, and `submit_subtasks` comes before `ask_clarification` (after the review, `f4b9191`). On the last step the model sees all final tools. Prioritization passes its one submit and behaves as before.
- **`ask_clarification` out of the set.** When the user has already answered or asked for no questions, this tool is not in the set at all, rather than "there, but rejected".
- **Mock for two agents.** The scenario is picked by the tool names the model sees, so `LLM_PROVIDER=mock` serves both agents.
- **Search.** `%`, `_` and `\` are escaped, the value goes as a parameter through drizzle `ilike`. An empty word list gives `[]`, because `or()` without conditions matches everything.
- **No fallback.** Anything other than an accepted final call gives 422 `AGENT_FAILED` with the trace; the client sees only the reason category, the raw provider error goes to the server log.
- **Dialog.** A pure reducer with states, an `AbortController` per session: closing cancels the request to the agent. The create request is not cancelled, because it may already have written data.

## Tech lead's decisions

- `skipClarification: false` together with `clarification` → 400. More reliable, web simply does not send this key.
- Search returns done tasks and the task itself too: the model sees everything, so it does not create a duplicate.
- When the first model call fails, the API returns `trace: []`, and the UI says «The agent failed before it recorded any step.» The API was not changed.

## Where the agents were wrong on the first try

API:

| What happened | How it was noticed | What was fixed |
|---|---|---|
| Two expectations in the validator tests were wrong: the error names the title already after trim, and zod gives the item error first, then the array size error | Vitest | `6fe1c8c` |
| 7 files not formatted | Prettier | `27f3cef` |
| `toResponse` came out long, with two `submitted` branches | The agent itself, on self-review | `e18dbc5` |
| There were no tests for building the prompt and for the real mock picking the scenario by the tool set | The agent itself | `caabad0` |

Typecheck and lint passed on the first draft: the agent checked the AI SDK v7 and drizzle names against `.d.ts` before writing code.

Web:

| What happened | How it was noticed | What was fixed |
|---|---|---|
| 3 files not formatted | Prettier | `5a75297` |
| The map of error titles was indexed through `as` | The agent itself, by a style rule | `4bef939` |
| Under the decomposition questions there was «Stopped by: Plan submitted»: the label from PR5 was written for prioritization only | Screenshot | `ce0bfd2` |
| A server error on item 3 had no hint next to the Create button; the items are tall, the list scrolls | Screenshots | `fcc3dc9` |
| After every step change focus fell to the page | Screenshots, keyboard check | `1ca5d6a`: `autoFocus` (replaced later, see the review) |
| A test expected `checked` before `autofocus`, and React writes them the other way round | The test failed | in `65d0d06` |
| With a wrong key the dialog showed an error without a trace and with a wrong title: the API returns `trace: []`, and `AgentTrace` draws nothing for an empty list | Browser | `1dec5f8` |
| After moving to one focus mechanism, on open focus fell to the container, not the first element: `showModal` focuses the first focusable element, and `tabIndex=-1` counts too | Browser, keyboard check | `81a4c81` |

## What the review found

| Review | Head | Verdict | Finding | What was done |
|---|---|---|---|---|
| `nest-pr-reviewer` (API) | 1dec5f8 | APPROVE, 3 MINOR + a test gap | COR-1: two accepted final calls in one step, the order decides questions or plan | `f4b9191`: the plan wins; a line in the prompt "Call exactly one of ask_clarification or submit_subtasks, alone in its step." |
| | | | ARC-1: the final tool names can drift from the set without a type error | `1a2ea5d` |
| | | | TST-1: nothing pins 503 before 404 | `7983276` |
| | | | TST-2: no timeout test | `1740c31` |
| `frontend-pr-reviewer` (web) | 1dec5f8 | APPROVE after W1 | W1 MAJOR: empty answer, the screen reader hears nothing | `888b5a4` |
| | | | W2: `autoFocus` works only because the first step has none (PR3 broke exactly this way) | `3d78ac4`: one focus effect per step change |
| | | | W3: after a create error focus is lost | `3d78ac4` |
| | | | W4: Esc during create, the result is not visible, a second set can be created | `cf9255c` |
| | | | W5: request cancellation and list refresh without tests | `acb9221` |
| | | | W6: opacity drops contrast below 4.5:1 | `d5d5de0` |
| | | | W7: SCSS duplication | Accepted as is: a matter of taste |
| | | | W8: `getMaxSteps` in the wrong file | `96263f4` |

Why the plan beats the questions (COR-1, API developer): the plan has already passed the check, and the user confirms every item anyway. Choosing the questions would throw this work away and cost another model round on the free tier limit.

## Runs on real Gemini

Model `gemini-3.5-flash-lite`, free tier, seed data.

Through the API (curl):

| Task | What Gemini returned | Time |
|---|---|---|
| #4 «Make onboarding better» | 2 questions, `search_tasks` → `ask_clarification` | 1.7 s |
| #4 with answers | 4 subtasks, 2 assumptions | 2.0 s |
| #3 without questions | 4 subtasks, 2 assumptions | 2.5 s |
| #11 (Ukrainian) | 3 subtasks and assumptions in Ukrainian | 2.8 s |

Through the UI (headless Chromium): #4 → 2 questions → answers → 5 subtasks created, on the page without a reload; #3 «Don't ask questions» → a plan with assumptions.

All runs took 2 steps, the answer was accepted on the first try. The reply language matches the task's language; with one task the rule works reliably, unlike prioritization, where the languages in the list are mixed. Subtasks take the task's priority (#4 low → all low). The prompt line from COR-1 was added after these runs, not checked on Gemini.

## Tech lead's check

- After each stage, locally `lint`, `typecheck`, `test`, `format:check`: 3 + 151 + 75 after the API, 3 + 151 + 118 after web, 3 + 155 + 134 after the review fixes. All green.
- Read `decompose.agent.ts` and the prompt; looked at the developer's screenshots.
- Mutation after the fixes: broke `isClosable` → test red, file restored.
- Together the developers checked 4 + 13 lines by mutation before the review and 5 + 10 after; each mutation gave a red test or typecheck.

## Not checked

- Screen reader (focus checked only through `activeElement`).
- Closing the dialog while the create request is in flight (only the code and the reducer tests; Esc at that moment is now ignored).
- How Gemini reacts to the new prompt line from COR-1.
