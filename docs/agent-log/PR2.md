# PR2 — add tasks api with batch endpoint

Raw material for `AGENT_LOG.md`.

## Before PR2: the tech lead wrote the PR0 and PR1 logs inaccurately

Oleksandr asked the tech lead to check `PR0-research.md` and `PR1.md` itself against what he had written in the chat.

| What happened | What was fixed |
|---|---|
| The tech lead put the fallback formula of agent A under "what was not delegated", although the architect proposed it and Oleksandr only approved it | Split into "set himself", "decided himself", "approved the agent's proposal" |
| The log did not have Oleksandr's contribution to the task statement: the stack with reasons, launching sub-agents, the BMAD idea, the rule "the agent always asks where to put a task" | Added |
| The tech lead's prompt, marked "verbatim", was cut with ellipses | The prompts are given in full, only local paths shortened, with a note saying so |
| It said "used the `harness-build` skill", while the tech lead actually followed its process without calling the skill | Reworded |
| Stale facts: "4 commits" instead of 6; not recorded that the tech lead stopped at 0.85 GB RAM; no review rounds | Fixed, a review table added |

The fixes went in a separate commit `81375c7` in PR1, history was not rewritten. Oleksandr's prompts did not change, they were verbatim from the start (since PR15 the Russian or mixed ones are translated into Ukrainian).

## Who did what

PR: https://github.com/ouvarov/devlog/pull/2

| Role | Agent | What |
|---|---|---|
| Tech lead | main session as tech lead (`harness-build` process) | Task and 9 criteria in `task.md`, check, decisions on findings |
| Developer | `backend-developer` (Opus) | Schemas, 6 endpoints, error filter, e2e tests, 7 commits |
| Reviewer | `nest-pr-reviewer` | Review from a clean context |

Oleksandr: «змержив, давай PR2» (merged, let's do PR2).

## Tech lead's prompts to the developer (verbatim, local paths shortened)

Task:

```
Task: PR2 of DevLog, "add tasks api with batch endpoint".

Repo: C:\MyProject\devlog (ouvarov/devlog), branch `tasks-api` is checked out, based on main with PR1 merged. Commit locally, do not push.

Read first:
1. ...\tasks-api\task.md — scope, rules and acceptance criteria. This is the contract.
2. ...\holywater-devlog\DESIGN.md — sections "API" and "Data model". "Decisions by Oleksandr" and "Changes after adversarial review" override earlier text.
3. The existing code from PR1: apps/api/src (DbModule, schema, env, health), packages/shared/src, eslint and prettier config. Follow its patterns.
4. ...\holywater-devlog\research\tech-research.md where you need versions. Trust it and the installed packages over your memory (NestJS 12 ESM, drizzle-orm 0.45.x, zod 4, Vitest).

Load the skills `code-style-backend` and `nest-architecture-review`, and follow the first and avoid what the second would flag. Also load `nest-data-perf-review` for the list query, the subtask counts (no N+1) and the batch transaction.

Notes:
- Check the installed Nest 12 for a built-in standard-schema / zod validation pipe before writing your own; use it only if it returns field paths in the 400.
- Criterion 7: PGlite has one connection. Write the parallel-batch test first and see what really happens; if transactions interleave badly, serialize batch in the repository and say how.
- Do not add agent-only repository methods (search, listOpenForAgent); they come with the agents.
- The laptop has little RAM: one heavy command at a time, no dev servers left running.
- Commits: short, lowercase, verb first, no prefix, no Co-Authored-By or any Claude attribution.

In your report list every place where your first attempt was wrong (API that did not exist, failing test, wrong assumption) and what fixed it. They go into the project's AGENT_LOG, so be specific and honest.
```

Fixes after the review:

```
PR2 review came back APPROVE with MINORs. Please fix four, one commit each, no push.

1. ORC-1: the largest batch the schema allows (20 creates × 5000-char descriptions, and Cyrillic is 2 bytes per char) is over Express's default 100kb JSON limit, so it gets 413 before validation. Set the JSON body limit to 256kb with `app.useBodyParser('json', { limit: '256kb' })` in main.ts and in the e2e app setup (one shared place if you can). Add an e2e test: a max-size batch with Cyrillic descriptions succeeds.
2. COR-1: `api-exception.filter.ts` maps every 4xx except 404/409 to `VALIDATION_FAILED`, so 413/415 look like validation errors. Add a `BAD_REQUEST` code to `API_ERROR_CODES` for 4xx that are not our validation failures, keep `VALIDATION_FAILED` only for the validation pipe. Cover it in the filter spec.
3. TST-1: removing `.limit(MAX_LIST_SIZE)` fails no test. Add one (insert 501 top-level rows directly, expect 500).
4. ORC-3: the 500 log line has the stack but no method and URL. Add them.

Do not touch docs/agent-log (I write it). Run lint, typecheck, test after. Same rules: no attribution, no dev servers left running. Report commits, checks and anything wrong on the first try.
```

## Where the agent was wrong on the first try

| What happened | How it was noticed | What was fixed |
|---|---|---|
| The agent assumed zod puts an unknown field into `issue.path`. In fact it is `{ code: 'unrecognized_keys', keys: ['extra'], path: [] }`, and the 400 error did not name the field, so criterion 3 was not met | The agent checked with a quick run | The exception factory expands `keys` into the path: `['update', 0, 'changes', 'extra']` |
| The pipe imported types from `@standard-schema/spec`, which is not in the api dependencies | The agent | The type is derived from the options of the built-in Nest pipe |
| The repository used `@/db/...` imports, but the api has no alias configured | The agent | Relative imports, as in the PR1 code |
| Typecheck failed on an unused import | `tsc` | Removed |
| `PATCH { parentId }` returned an extra error «At least one field must be changed»: zod 4 runs `.refine` even after an unknown field error | A test | `when: (payload) => payload.issues.length === 0` in both refines |
| Comparing the status with an enum broke the lint rule `no-unsafe-enum-comparison` | ESLint | The parameter is typed as `HttpStatus` |
| A sed command meant to make `tx` required also renamed a variable in another method | The agent saw it in the grep output before running | Fixed by hand |
| The e2e app type `NestExpressApplication<App>` did not fit the supertest type | `tsc` | The default type |

The agent also broke the code on purpose to make sure the tests are real: removed the transaction (the rollback test fails), queried the database bypassing the transaction (the query hangs until the timeout) and removed the top-level filter (5 tests fail). It reverted everything.

The PGlite risk turned out to be the opposite of what was expected. PGlite runs parallel batches one after another anyway, but a database query that bypasses an open transaction waits forever. So repository methods inside a transaction must get `tx`, otherwise the code does not compile.

## What the review found

| Review | Head | Verdict | Finding | What was done |
|---|---|---|---|---|
| `nest-pr-reviewer` | 93f8cd6 | APPROVE, 7 MINOR | The largest batch the schema allows (20 tasks of 5000 characters, Cyrillic is 2 bytes per character) is over the Express 100 KB limit: 413 before validation. The agents will write in the user's language | A 256 KB limit in one place for main and e2e, a test with Cyrillic |
| | | | All 4xx except 404/409 had the code `VALIDATION_FAILED` | New code `BAD_REQUEST`; `VALIDATION_FAILED` only from validation |
| | | | If the 500 list limit is removed, no test fails | A test with 501 rows |
| | | | The 500 error log has no method and URL | Added |
| | | | The PR2 log describes only the fixes to the earlier logs | This section |
| | | | `TasksService` throws HTTP exceptions, and the agents' tools will call it directly | Deferred to PR4 |
| | | | Batch runs the creates first, then the updates | Deferred to PR4: document it in the agents' design |

The developer added one decision of its own: a separate pipe for `:id`, so a non-numeric value (`abc`) gives `VALIDATION_FAILED` with the path `id`. The tech lead accepted it.

Correction in PR3: it was first written here that a number out of range also gets the path `id`. The second-round review (ORC-5) noticed that this is not so: such a number passes the pipe, and Postgres gives the error (22003), that is `VALIDATION_FAILED` without `issues`. The text was fixed, not the code, because for the UI there is no difference.

## Tech lead's check

- After each round it ran `lint`, `typecheck` and `test` locally (53, then 58 tests), all green.
- Read `tasks.service.ts` against the rules from `task.md` and the error filter after the fixes.
