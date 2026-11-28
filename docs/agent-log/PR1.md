# PR1 — scaffold monorepo with shared, api and web

Raw material for `AGENT_LOG.md`. PR: https://github.com/ouvarov/devlog/pull/1

## Who did what

| Role | Agent | What |
|---|---|---|
| Tech lead | main session as tech lead (`harness-build` process) | Task and criteria in `task.md`, checking the result, decisions on open questions and review findings |
| Developer | `backend-developer` (Opus) | Code, tests, manual checks, 6 commits |
| API reviewer | `nest-pr-reviewer` | 2 review rounds |
| Frontend reviewer | `frontend-pr-reviewer` | 1 review round |

Oleksandr said «так давай, починай» (ok, go, start). The tech lead saw that only 0.85 GB of RAM was free and stopped: it asked to free memory. After «закрив, перевір пам'ять і запускай» (closed it, check the memory and launch) it checked again (3.7 GB) and launched the developer.

## Tech lead's prompts to the developer (verbatim, local paths shortened)

Task:

```
Task: PR1 of DevLog, "scaffold monorepo with shared, api and web".

Repo: C:\MyProject\devlog (ouvarov/devlog), branch `scaffold-monorepo` is checked out. Commit locally, do not push.

Read first:
1. ...\scaffold-monorepo\task.md — scope and acceptance criteria for this PR. This is the contract.
2. ...\holywater-devlog\DESIGN.md — the whole design. The sections "Decisions by Oleksandr" and "Changes after adversarial review" override earlier sections (PGlite only, no DATABASE_URL switch; no Next rewrites, the browser calls the API at NEXT_PUBLIC_API_URL with CORS; the API starts without an LLM key; Prettier config).
3. ...\holywater-devlog\research\tech-research.md — verified versions and setup sketches (sections 3, 4, 5). Trust its versions over your memory: NestJS 12 is ESM-only, drizzle-orm 0.45.x + drizzle-kit 0.31.x (not the 1.0 RC the Drizzle docs now show), Vitest + unplugin-swc rather than Jest, Next 16, zod 4.

Load the skills `code-style-backend` and `code-style-frontend` and follow them (this is an ouvarov/* repo). For the Nest layout also load `nest-architecture-review` and avoid what it would flag.

Notes:
- The laptop has little RAM. Run one heavy command at a time, do not leave dev servers running when you finish, and no parallel installs.
- Check acceptance criterion 1 for real: start `npm run dev`, hit `/health`, check the web page, then stop it. Criterion 3: do the 5 restarts. Criterion 2: if you cannot switch Node versions, unit-test the version check function and say so.
- If something in the design does not work with the real packages (for example a Drizzle type, a Nest 12 API, PGlite close), pick the smallest fix and report it as a deviation.
- Commits: short, lowercase, verb first, no prefix, no Co-Authored-By or any Claude attribution.

In your report, besides the usual, list every place where your first attempt was wrong (wrong API version, failing command, config that did not work) and what fixed it. Those go into the project's AGENT_LOG, so be specific and honest.
```

Fix after the tech lead's check:

```
One fix for PR1 before the draft PR: move ESLint to 10.

Answers to your open questions:
- ESLint: the "ESLint 9" in task.md was my spec, not the task's. Move `eslint` and `@eslint/js` to the latest 10.x (check the registry). typescript-eslint 8.74.0 and eslint-plugin-react-hooks 7.1.1 both accept ^10, I checked. Fix whatever the flat config needs for 10, then run lint, typecheck and test again. Exact pins as before. One new commit, no amend.
- Keep `apps/web/AGENTS.md`.
- Criterion 2 by unit test is accepted. Do not try to get another Node binary.

Same rules: commit locally, no push, no attribution, leave no dev servers running. Report the commit, the check results, and anything that went wrong on the first try.
```

Fixes after the first review:

```
PR1 review came back APPROVE with MINORs. Please fix two of them, one commit each, then push is mine (do not push).

1. COR-1: `apps/api/src/config/env.schema.ts:12` — `WEB_ORIGIN` passes `z.url()` with a trailing slash or a path, but `cors` echoes the fixed string as `Access-Control-Allow-Origin`, so the browser rejects it. Normalize with a transform to `new URL(value).origin` (default stays `http://localhost:3000`) and add a spec case for `http://localhost:3000/`.
2. DP-1: `apps/api/src/db/schema/tasks.ts:32-33` — the check constraints hardcode the status and priority lists. Build them from `TASK_STATUSES` / `TASK_PRIORITIES` in `@devlog/shared` (sql.raw is acceptable since the values are compile-time constants, quote them properly). Run `drizzle-kit generate` and confirm the generated SQL is unchanged, so no new migration appears; if a migration does appear, tell me why instead of committing it.

Run lint, typecheck and test after. Same rules: local commits, no attribution, no dev servers left running. Report commits, checks and anything wrong on the first try.
```

## Where the agent was wrong on the first try

| What happened | How it was noticed | What was fixed |
|---|---|---|
| The API crashed on the first `npm run dev`: `ENOENT ... mkdir '...\apps\api\.data\pglite'` (PGlite does not create the parent folder) | The agent itself during a real run | `mkdir(..., { recursive: true })` before `PGlite.create` |
| The import sorting plugin moved `import 'reflect-metadata'` below the Nest imports | The agent itself after formatting | The import was removed: `@nestjs/common` pulls it in itself, the tests confirmed it |
| `prettier --check` failed on the existing `README.md` and `PR0-research.md` | The agent during checks | `*.md` in `.prettierignore`, so Oleksandr's text is not reformatted |
| Two package versions were written from memory wrongly (`@types/node`, `@types/react-dom`) | The agent checked npm before installing | Fixed to the real versions |
| Deprecated helper `tseslint.config(...)` | The agent before the first run | `defineConfig` from `eslint/config` |
| The newest TypeScript 7 is incompatible with typescript-eslint (`<6.1.0`) | The agent during install | TS pinned to 6.0.3 |
| ESLint 9 is no longer supported, npm warns on every install. The tech lead itself had put version 9 in the task | The agent reported it, the tech lead decided | Move to ESLint 10.15.0 in a separate commit |
| The first 5-restart test counted rows between cycles, and a clean close could hide data damage after a hard kill | The agent itself | Added a variant with 5 kills in a row and one count at the end |
| Lint checks ran from the wrong folder (`npx --prefix` from the home folder), twice | The agent saw the ESLint error | Run through `npm --prefix ... run lint` |

## What the reviews found

| Review | Head | Verdict | Findings | What was done |
|---|---|---|---|---|
| `nest-pr-reviewer` | c019e08 | APPROVE | `WEB_ORIGIN` with a trailing slash breaks CORS | Fixed: the value is cut to the origin, a test added |
| | | | The status and priority lists in the database check constraints are typed by hand, not taken from shared: no new migration will be generated | Fixed: lists from the shared constants, `drizzle-kit` confirmed the SQL did not change |
| | | | `db:reset` deletes the database even when the API is running | Left on purpose: a line in the README in PR7 |
| `nest-pr-reviewer`, changes only | e393acb | APPROVE | Both fixes confirmed, no new problems | — |
| `frontend-pr-reviewer` | e393acb | APPROVE | The `/health` check has no retries; an unneeded `zod` in web | Moved to PR3 (TanStack Query) |
| | | | Opening through `127.0.0.1` instead of `localhost` does not pass CORS | A line in the README in PR7 |
| | | | Not checked whether `NEXT_PUBLIC_API_URL` is picked up from the root `.env` | Manual check in PR3 |

The reviewers read the PR from a clean context: they got only the repo, the PR number and the criteria, without the developer's and the tech lead's reasoning.

## What did not work and why

- The agent was not given permission to download Node 20 through `npx -p node@20`. The tech lead did not work around it. The refusal on an old Node version is covered by unit tests, and a real run on Node 20 and 22.12 stayed unchecked.

## Tech lead's check

The tech lead did not take the developer's report on trust and checked it itself:
- after each round it ran `lint`, `typecheck` and `test` locally, all green;
- read `db.module.ts`, `env.schema.ts`, `.env.example`, `.gitignore` and the diff of the fixes against the criteria;
- before asking for the move to ESLint 10, checked the plugins' peer dependencies through npm.

## Human decisions

- The repository is public, named `ouvarov/devlog`.
- The developer was launched only after Oleksandr freed memory.
- Oleksandr does the merge.
