# PR3 — add tasks ui

Raw material for `AGENT_LOG.md`.

Oleksandr's chat quotes that were in Russian or mixed Russian and Ukrainian are translated into Ukrainian.

## Who did what

PR: https://github.com/ouvarov/devlog/pull/3

| Role | Agent | What |
|---|---|---|
| Tech lead | main session as tech lead (`harness-build` process) | Task and 11 criteria in `task.md`, check, decisions on findings, this log |
| Developer | `frontend-developer` (Opus) | UI, tests, checking the criteria in headless Chrome, 12 commits |
| Reviewer | `frontend-pr-reviewer` | Two review rounds from a clean context |

Oleksandr: «змержив, давай PR2» (merged, let's do PR2), then after the PR2 merge: «дон, роби» (done, do it).

The first commit of the branch, `d35b341`, fixes the PR2 log (finding ORC-5 from the second PR2 review round).

## The agent's first output is kept

Following the adversarial review of the plan, the first UI scaffold has to stay in the history before any manual edits. So the developer got a rule: the first commit is the UI as the agent wrote it, before lint, typecheck and a run. Every fix in its own commit.

- First output: `73fa40d add tasks ui, first draft before any check`.
- After it 5 fixes by the developer and 6 fixes after the review, each in its own commit.

## Tech lead's prompts to the developer (verbatim, local paths shortened)

Task:

```
Task: PR3 of DevLog, "add tasks ui".

Repo: ...\devlog (ouvarov/devlog), branch `tasks-ui` is checked out, based on main with PR2 merged. Commit locally, do not push.

Read first:
1. ...\tasks-ui\task.md — scope and acceptance criteria. This is the contract.
2. ...\holywater-devlog\DESIGN.md — sections "API" (including the "As built in PR2" note: never assume `issues` is present), "Frontend", "Decisions by Oleksandr" and "Changes after adversarial review". The last two override "Frontend": no Next proxy (browser calls `NEXT_PUBLIC_API_URL`, CORS is already on), UI in English.
3. The existing code: apps/web (ApiStatus, useApiHealth, config/api.ts, tokens), packages/shared/src (task.ts, api-error.ts — use these schemas and types, do not redefine them), apps/api/src/tasks (controller and e2e spec show the real responses), eslint and prettier config.
4. apps/web/AGENTS.md: this is Next 16. Read the relevant guides in node_modules/next/dist/docs/ before writing pages (search params, client components, Suspense). Trust installed packages over memory; check the installed version of anything you add.

Load the skills `code-style-frontend` and `react-solid-review`; follow the first and avoid what the second would flag.

Evidence of the AI process (the task asks for it): make your first commit the UI as you first wrote it, before you run lint, typecheck or the app, even if it is broken. Every fix after that goes in its own commit. Say the sha of that first commit in your report.

Notes:
- Run the API and web yourself to check the criteria (npm run dev from the repo root, or the two workspaces). PGlite data is in apps/api/.data; `npm run db:reset` restores the 14 seed tasks. Stop every dev server before you finish.
- Criterion 9: start the API with PORT=4001 and web with NEXT_PUBLIC_API_URL=http://localhost:4001 once, and confirm the browser calls 4001.
- The laptop has little RAM (under 3 GB free): one heavy command at a time, no servers left running.
- Commits: short, lowercase, verb first, no prefix, no Co-Authored-By or any Claude attribution.
- Do not touch docs/agent-log (the tech lead writes it).

In your report: commits, checks run and their result, how you checked each acceptance criterion (by hand or by test), and every place where your first attempt was wrong (API that did not exist, Next 16 difference, failing check, wrong assumption) and what fixed it. These go into the project's AGENT_LOG, so be specific and honest.
```

Fixes after the review:

```
PR3 review came back REQUEST CHANGES: one MAJOR and five MINORs. Please fix them, one commit each, and do not push.

1. MAJOR: `invalidateQueries({ queryKey: ['tasks'] })` only refetches active queries. After a delete on /tasks/[id], `router.push` lands on a list that still shows the deleted parent and its subtasks from the cache until a background refetch. After "Add subtask", going back shows the old counter. Fix: pass `refetchType: 'all'` in useCreateTask, useUpdateTask and useDeleteTask. Keep `removeQueries` before the invalidation in delete. Check it in the browser: delete a parent from its page, and the list must not show it, not even for one frame.
2. EditTaskButton: `initialValues` is rebuilt from props on every render, while the inputs are uncontrolled. A refetch while the dialog is open then makes untouched fields count as changed. Snapshot the values when the dialog opens. Also compare the trimmed title and description, so a whitespace-only change sends no PATCH. If nothing changed, close the dialog without a request.
3. Tests that would stay green if the code broke. Add cases for:
   - the `status` param in `toListQuery` (api/tasks.ts);
   - both directions of `needsDoneConfirmation`;
   - the request URL being built from `API_URL`;
   - the `too_big` message;
   - the `issues: []` fallback in `getSubmitErrors`;
   - one small test with a real `QueryClient` showing that an inactive `['tasks', filters]` query is refetched after a mutation.
4. TaskStatusControl: `disabled={isPending}` drops focus to `<body>`. Keep the select focusable, for example with `aria-busy`, and ignore changes while pending.
5. Hide "Add subtask" on a parent with status `done`. The API rejects it anyway.
6. Clear `mutation.error` in TaskStatusControl and DeleteTaskButton when the user acts again, for example by calling `reset()` before `mutate` or when the confirm dialog opens.

Do not touch docs/agent-log. Run lint, typecheck, `npm test` and `format:check` afterwards. Stop every dev server before you finish. No attribution. In your report, list the commits, the checks and anything that went wrong on the first try.
```

## Where the agent was wrong on the first try

Lint and typecheck passed on the first run. All the errors below were found by Prettier, the browser or the review.

| What happened | How it was noticed | What was fixed |
|---|---|---|
| 5 files not formatted by Prettier: order of `type` imports and line wrapping | `npm run format:check` | `cf7a1bc` |
| The filter `<label>` wrapped the `<select>`, so the field's accessible name was «Status All …» instead of «Status». A screen reader would get the same | The agent's browser script: `getByLabel('Status')` did not find the field | `76428b7`: label next to it, through `htmlFor` |
| `retry: 1` for all queries also retried 4xx answers: `/tasks/999999` gave two 404 answers | Network log in the browser script | `1fec91c`: retry only on a network error and 5xx |
| `autoFocus` on the confirm button and the title field did not work: `showModal()` in a native `<dialog>` moves focus to the first element after mounting | Screenshot of the dialog, then `document.activeElement` | `d5d52e6`: the prop removed. Focus on Title in the form and on Cancel in the confirmation, which is safer for delete |
| Expanded subtasks sat 4px to the left of the parent's title and did not look nested | Screenshot | `6f5d5e6` |
| After deleting a parent from the task page, the list showed the deleted task from the cache until a background refetch. After «Add subtask» the counter in the list was old. `invalidateQueries` refetches only active queries by default, and there is no list on the task page | Review, round 1 (MAJOR). The tech lead checked it in the hooks code | `089d4a4`: a shared `invalidateTasks` with `refetchType: 'all'` and a test with a real `QueryClient` |
| The edit form compared values with props that update during a refetch. Then unchanged fields could go into the PATCH with old values. A whitespace-only change gave an extra request | Review, round 1 | `c39ba77`: a snapshot of the values on open, comparison after trim, no request if nothing changed |
| 5 lines of code could be broken and the tests would stay green (the `status` param in the URL, `needsDoneConfirmation`, `API_URL`, the `too_big` message, `issues: []`) | Review, round 1 | `f6b9dd3`: the agent broke all 5 lines, each new test failed exactly once, then it reverted them |
| `disabled` on the status select while saving dropped focus to `<body>` | Review, round 1 | `0cee7b0`: `aria-busy` |
| «Add subtask» was shown on a done task, although the API rejects it | Review, round 1 | `6ee8ce8` |
| A status change or delete error stayed on screen after a new attempt | Review, round 1 | `fd6b05b`: `reset()` before a new action |

Errors in the agent's own browser script, not in the product:
- Next has its own `role="alert"` (route announcer), and the script took it for an error message.
- The counter counted requests instead of responses. In dev React StrictMode mounts twice, and the first request is cancelled.
- The script sent the `visibilitychange` event to `document`, while TanStack Query v5 listens on `window`.
- `selectOption` in Playwright does not focus the element.

The agent also checked that the browser check catches the main bug. It temporarily removed `refetchType: 'all'`, and both checks failed with the same symptom the review described.

## What the review found

| Review | Head | Verdict | Finding | What was done |
|---|---|---|---|---|
| `frontend-pr-reviewer` | 6f5d5e6 | REQUEST CHANGES, 1 MAJOR, 5 MINOR | Stale list after deleting and adding a subtask | Fixed |
| | | | The edit form compares with props that change | Fixed |
| | | | Tests that will not fail | Added |
| | | | Focus after a status change | Fixed |
| | | | «Add subtask» on done | Hidden |
| | | | Errors are not cleared | Fixed |
| `frontend-pr-reviewer` | fd6b05b | APPROVE, 3 MINOR | After a parent is deleted, the cached subtask details are refetched and give 404 | Accepted: the user does not see it, one extra request per cached task |
| | | | While an update is running, a second status choice is ignored | Accepted: that is intended |
| | | | The test checks only `invalidateTasks`, not the hooks themselves | Accepted: the hook is one line, the browser check catches the main bug |

## Tech lead's check

- After each round it ran `lint`, `typecheck` and `test` locally: first 3 + 58 + 24 tests, then 3 + 58 + 34. All green.
- Read `client.ts`, `taskForm.ts`, `taskListFilters.ts` and `invalidateTasks.ts`.
- Checked the MAJOR from the first round in the hooks code before handing it to the developer.

## Not checked

- `next build` and browsers other than Chrome. No screen reader was run.
- A 400 with `issues` end to end: client validation blocks everything the server would reject with `issues`. So it was checked on a stubbed response and unit tests.
