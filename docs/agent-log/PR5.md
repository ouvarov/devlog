# PR5 — add prioritization panel and agent trace

Raw material for `AGENT_LOG.md`.

## Who did what

PR: https://github.com/ouvarov/devlog/pull/5

| Role | Agent | What |
|---|---|---|
| Tech lead | main session as tech lead (`harness-build` process) | Task and 11 criteria in `task.md`, check, a run on real Gemini through the UI, this log |
| Developer | `frontend-developer` (Opus) | Prioritization panel, provider badge, trace, tests, 12 commits |
| Reviewer | `frontend-pr-reviewer` | Review from a clean context |

Oleksandr: «змержив, давай PR5» (merged, let's do PR5).

## The agent's first output is kept

- First output: `7ae3e63 add prioritization panel and agent trace, first draft before checks`.
- After it 5 fixes by the developer and 6 fixes after the review, each in its own commit.

## Tech lead's prompts to the developer (verbatim, local paths shortened)

Task:

```
Task: PR5 of DevLog, "add prioritization panel and agent trace".

Repo: ...\devlog (ouvarov/devlog), branch `agents-ui` is checked out, based on main with PR4 merged. Commit locally, do not push.

Read first:
1. ...\agents-ui\task.md — scope and acceptance criteria. This is the contract.
2. ...\holywater-devlog\DESIGN.md — sections "API", "Frontend" (with its PR5 note on `skipped` and `meta.steps`), "Decisions by Oleksandr" and "Changes after adversarial review". The last two override "Frontend": no Next proxy, UI in English, 503 banner without a key, running indicator with elapsed time.
3. The existing code: apps/web (api client, query keys, hooks, components and tokens from PR3), packages/shared/src/agent.ts and api-error.ts (use these schemas and types, do not redefine them), apps/api/src/agents and apps/api/src/llm (controller, e2e spec and mock show the real responses). Do not change apps/api.
4. apps/web/AGENTS.md: this is Next 16. Check the guides in node_modules/next/dist/docs/ for anything you are not sure of. Trust installed packages over memory.

Load the skills `code-style-frontend` and `react-solid-review`; follow the first and avoid what the second would flag.

Evidence of the AI process: make your first commit the UI as you first wrote it, before you run lint, typecheck or the app, even if it is broken. Every fix after that goes in its own commit. Say the sha of that first commit in your report.

Notes:
- Run the API with `LLM_PROVIDER=mock` and the web to check the criteria by hand (npm run dev from the repo root, or the two workspaces). `npm run db:reset` restores the 14 seed tasks. For criterion 3 mark tasks done through the API or the UI, then reset. For criterion 2 restart the API with `LLM_PROVIDER=google` and an obviously invalid key (never a real one; there is a real key in .env — do not print it, do not change .env, pass the variables on the command line). Stop every dev server before you finish.
- No real Gemini calls from you: the tech lead runs criterion 11.
- The laptop has little RAM (under 3 GB free): one heavy command at a time, no servers left running.
- Commits: short, lowercase, verb first, no prefix, no Co-Authored-By or any Claude attribution.
- Do not touch docs/agent-log (the tech lead writes it).

In your report: commits, checks run and their result, how you checked each acceptance criterion (by hand or by test), anything the API lacks for the panel, and every place where your first attempt was wrong (API that did not exist, Next 16 or React 19 difference, failing check, wrong assumption) and what fixed it. These go into the project's AGENT_LOG, so be specific and honest.
```

Fixes after the review:

```
PR5 review came back APPROVE with 6 MINORs; please fix these, one commit per item, and do not push. Branch agents-ui (already pushed by the tech lead at e124afe, so commit on top).

1. F1 (usePlanTasks.ts): `#id` also means "not loaded yet". If GET /tasks errors or is still pending, `unlistedIds` is [] and every row shows an unlinked `#id`, permanently if the list errored; ids missing from the list show `#14` until the detail fetch returns. Fix: when the list errored, fetch the plan ids by id; while the list or a detail fetch is pending, render a loading placeholder instead of `#id`. `#id` without link only for a task that is really gone (404). Choose the shape (e.g. a `loading` state in the resolved item) and say why.
2. F2 tests that go red when the line breaks, no new dependency: extract `getUnlistedIds` and `getElapsedSeconds` as pure helpers and test them; export the mutation error handler taking a QueryClient and assert 503 LLM_NOT_CONFIGURED invalidates ['agents'] and 429 does not (see invalidateTasks.spec.ts for a bare QueryClient); add a renderToStaticMarkup case for PrioritizePlanView with the skipped banner and one with the fallback banner. Check by mutation that each new test fails when its line is broken.
3. F3 (usePrioritize.ts, PrioritizePanel.tsx): `onError` awaits the invalidation, so the spinner keeps counting until /agents settles. Use `void queryClient.invalidateQueries(...)`. Hide LoadError's Retry when the agents info says not configured (Retry would resend a request known to fail).
4. F4 accessibility, part: make the running status an always-rendered live region (a wrapper with role="status" that exists before the text goes in); set `aria-controls` only when the trace body is rendered. Leave the disabled Run button as is.
5. F5 (AgentTraceSteps.tsx): no empty `<ul>` for a step without tool calls; add a text-only step to the fixture and a test.
6. F6 SCSS: replace the magic values (2px borders, max-height 200px, 0.8s spin) with tokens or named variables following the existing _tokens.scss pattern; use the font-weight the existing code uses instead of repeated 600; add a prefers-reduced-motion rule for the spinner.

Run lint, typecheck, test and format:check. No dev servers needed unless you change behaviour you want to see; stop any you start. No attribution. In the report: commits, checks, mutation results, and anything that went wrong on the first try.
```

## Tech lead's decisions before the start

- **Mock failure scenarios.** In the running app the mock has only the success scenario, failure scenarios exist only in the API tests. So the fallback was checked by hand with a deliberately wrong Google key: the model answers with an error, the formula computes the plan. A rejected submit in the trace was checked with a test on a prepared response.
- **Render tests.** web has no testing-library and no jsdom. Rendering was checked through `renderToStaticMarkup` from `react-dom/server`, without new dependencies.

## Where the agent was wrong on the first try

| What happened | How it was noticed | What was fixed |
|---|---|---|
| A fixture with `as const` gave `readonly []`, and it could not be passed as `string[]` | typecheck | `676b053` |
| 3 files not formatted | Prettier | `dc2beaa` |
| The page was opened while the key was there, then the API was restarted without a key. The Run button stayed enabled, the badge showed Gemini | The agent itself, in the browser | `86aed37`: after a 503 `LLM_NOT_CONFIGURED` the agents info is reloaded |
| In a narrow column the Retry button stuck out of the frame: `GOOGLE_GENERATIVE_AI_API_KEY` is one long word without a break | The agent itself, on a screenshot | `614e1b7` |
| «3–5» was hardcoded in the panel text | The agent itself | `e124afe`: constants from shared |
| The check plan for criterion 4: remove `disabled` in the DOM and click. React blocks the click by the prop, not by the DOM attribute, so the request would not go out | The agent itself, before the check | Checked the real path: stale agents info (the row above) |

A few more of the agent's errors were in its check script, not in the app:
- it sent the `visibilitychange` event to `document`, while TanStack listens for it on `window`;
- a fake response for `/agents` without a CORS header did not pass.

## What the review found

| Review | Head | Verdict | Finding | What was done |
|---|---|---|---|---|
| `frontend-pr-reviewer` | e124afe | APPROVE, 6 MINOR | F1: an unlinked `#id` was shown also for a task that is still loading, and forever if the list errored | `c559f47`: a "loading" state, `#id` only after a 404 |
| | | | F2: the riskiest lines had no tests that would turn red | `59d2503`: tests for the id selection, the seconds counter, the refresh after a 503 and the banners |
| | | | F3: after a 503 the counter kept going until `/agents` answered; Retry allowed repeating a request that will surely fail | `e2a9e17` |
| | | | F4: accessibility. The run status was not announced; `aria-controls` pointed to a missing id | `0989719`. The advice to keep Run not `disabled` during the request was not accepted |
| | | | F5: an empty `<ul>` for a step without tool calls | `38d6080` |
| | | | F6: magic numbers in SCSS, animation without `prefers-reduced-motion` | `3459f24` |

Tech lead's decisions that the reviewer checked and did not dispute:
- `GET /tasks` returns only top-level tasks, so the panel fetches each subtask from the plan separately. An endpoint for a set of ids needs an API change, and that is not part of PR5.
- The run result lives in the component and disappears after going to another page. It is a snapshot, it does not need to be stored.

## Run on real Gemini through the UI

Model `gemini-3.5-flash-lite`, free tier, seed data, the Run button in headless Chromium.

200 in 3.0 s, 3 steps `list_tasks` → `get_task(7)` → `submit_plan`, plan accepted on the first try, 4034 / 252 tokens. Subtask 14 is in focus again, not the parent 7.

Reasons and summary are in **Ukrainian** again, although after the prompt fix in PR4 the second run was in English, and 12 of the 14 task titles are English. The first row in `list_tasks` is the Ukrainian task 12 (in progress, high). So the language rule on flash-lite is unreliable: one and the same prompt gave English and Ukrainian. Oleksandr decides what to do about it.

## Tech lead's check

- After each round, locally `lint`, `typecheck`, `test`, `format:check`: first 3 + 107 + 54, then web 75. All green.
- Read the hooks `usePrioritize`, `usePlanTasks`, the plan helpers and the panel; looked at the developer's screenshots (mock, fallback).
- The developer hung after the last fix and sent no report, so the tech lead ran the post-review checks and the mutation: an inverted filter in `getUnlistedIds` → test red, file restored.

## Not checked

- How a screen reader reads the panel (checked only with the keyboard).
- Many subtasks in one plan: each is a separate `GET /tasks/:id`.
