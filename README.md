# DevLog

DevLog is a simple task tracker for an engineering team with four built-in AI agents. The tracker can create, edit and delete tasks, filter by status and sort by priority or date; a task can have subtasks. The prioritization agent (A) looks at the open tasks and suggests where to start the day. The decomposition agent (B) breaks one task into subtasks, and if the task is too vague, it asks questions first. The status-update agent (C) reads a task with its subtasks and writes a short Slack-style update whose tone follows the facts: done, on track, at risk or blocked. The task-creation assistant (D) turns a rough text into a task that fits the board: a new task, a subtask of an existing one or a pointer to a duplicate. The agents run on real Gemini; to run without a key there is `LLM_PROVIDER=mock`.

**For the reviewer**: run with `npm install && npm run dev` (see [Running](#running)); the architecture is in [Architecture](#architecture); the agent design per agent in [How the agents work](#how-the-agents-work); wrong results and how the product handles them in [Wrong results on the real model](#wrong-results-on-the-real-model); the decisions in [Decisions and trade-offs](#decisions-and-trade-offs-рішення-і-компроміси); how the coding agents were used in [`AGENT_LOG.md`](AGENT_LOG.md).

## Running

Requires Node `^22.22.3 || ^24.15.0 || >=26.0.0` (the `engines` field in the root `package.json`, `.nvmrc` has 24). Before `npm run dev` the `predev` script checks the version and stops with an explanation if it does not fit.

```sh
npm install
npm run dev
```

- web: http://localhost:3000
- API: http://localhost:4000 (check: http://localhost:4000/health)

`npm run dev` starts three processes through `concurrently`: `tsc --watch` for `packages/shared`, `nest start --watch` for the API and `next dev --port 3000` for web. Before them `predev` builds `packages/shared`.

What happens on the first start: the API creates the folder `apps/api/.data/pglite`, applies the migrations from `apps/api/drizzle` and, if the tasks table is empty, adds 14 seed tasks (12 top-level and 2 subtasks). Later starts do not touch the data.

`.env` is optional. Without it the tracker works and the agents are disabled (see the LLM section).

No key? Put `LLM_PROVIDER=mock` in `.env` to try all four agents with pre-recorded answers.

Reset the database: stop the API, then `npm run db:reset`. The next API start creates the 14 tasks again.

Checks:

```sh
npm test              # tests of the Node check, API and web
npm run lint
npm run typecheck
npm run format:check
```

## Environment variables

One `.env` file in the repo root: `cp .env.example .env`. The API reads it through `@nestjs/config`, web through `apps/web/next.config.ts`. An empty value means "not set".

| Variable | Read by | Default | Meaning |
|---|---|---|---|
| `PORT` | API | `4000` | API port |
| `WEB_ORIGIN` | API | `http://localhost:3000` | The only origin CORS lets through to the API. A path and a trailing slash are dropped |
| `NEXT_PUBLIC_API_URL` | web | `http://localhost:4000` | API address the browser calls |
| `LLM_PROVIDER` | API | not set, which means `google` | `google` or `mock` |
| `GOOGLE_GENERATIVE_AI_API_KEY` | API | none | Gemini key from AI Studio |
| `GEMINI_MODEL` | API | `gemini-3.5-flash-lite` | Gemini model id |

The web port is fixed (`--port 3000` in `apps/web/package.json`). If you change `PORT`, change `NEXT_PUBLIC_API_URL` too.

## LLM

Only Gemini and `mock` are supported. The task asks for any LLM API and at least one agent on a real API; Gemini has a free tier. The agents reach the model through the Vercel AI SDK, so the agent code does not depend on the provider. Another provider means an AI SDK provider package, a branch in `apps/api/src/llm/llm-connection.ts`, a new value in `LLM_PROVIDERS` (`packages/shared/src/agent.ts`) and a key variable in `apps/api/src/config/env.schema.ts` and `.env.example`.

How to get a free key: open https://aistudio.google.com, click Get API key and paste the key into `.env`:

```sh
GOOGLE_GENERATIVE_AI_API_KEY=...
```

After changing `.env`, restart `npm run dev`.

Three modes:

- **Key present** (`LLM_PROVIDER` not set or `google`): the agents call `GEMINI_MODEL`.
- **No key and `LLM_PROVIDER` not set**: the API starts and the tracker works. `POST /agents/*` answer 503 `LLM_NOT_CONFIGURED`, the UI shows a «not configured» badge and a «No LLM key» banner, the agent run buttons (Run, Break down, Write update, Suggest) are disabled. If `LLM_PROVIDER=google` is set explicitly without a key, the API does not start and says which variable is missing.
- **`LLM_PROVIDER=mock`**: no real model is called. The answers are pre-recorded in `apps/api/src/llm/mock/`. Prioritization: `list_tasks` → `get_task` of the first in-progress task → `submit_plan` with the first three tasks of the list in focus. Decomposition: without answers, `search_tasks` → `ask_clarification` with two questions; with answers or without questions, `search_tasks` → `submit_subtasks` with three items «Mock part N: <title>» and one assumption. Status update: `get_task` of the task → `submit_status_update` with up to three done and three open subtasks (a task without subtasks goes to done or next by its status), tone `done` if the task or all of its subtasks are done, `at-risk` if it is stale, otherwise `on-track`, no blockers, and the summary «Mock summary for *<title>*: no real model was called.»; the code then builds the message as for a real model. Task-creation assistant: `search_tasks` with the words of the text; then, if questions are allowed and the text has fewer than three words, `ask_clarification` with two questions; otherwise `submit_draft` with the first line of the text as the title (up to 80 characters), the text as the description, medium priority, `todo`, and decision `duplicate` if a found task has the same title, else `new`. The UI shows a `mock · scripted-mock` badge and the line «Mock provider: answers are pre-recorded, no real model is called». Reasons, summary, subtasks, assumptions and the status message in the mock answers start with «Mock», questions do not. In the running app the mock only succeeds; failure scenarios exist only in the API tests.

On the Gemini free tier Google may use the requests to improve its products. Do not put private data in tasks.

## Data storage

PGlite is real Postgres compiled to WASM that runs inside the API process. The data lives in `apps/api/.data/pglite`. Why: the reviewer does not need to install anything, and the code works with real SQL and Drizzle migrations (`apps/api/drizzle`). The schema is `apps/api/src/db/schema`.

There is no `DATABASE_URL` switch. To move to a Postgres server, replace the driver in `apps/api/src/db/db.module.ts` (PGlite → node-postgres) and the type in `apps/api/src/db/database.ts`; the schema and migrations stay the same.

## Stack

- **Next 16** (React 19): web.
- **NestJS 12**: API. Chosen over bare Express because Nest gives module structure, DI, global pipes and filters (here validation with zod schemas and one error format) and still runs on top of Express (`@nestjs/platform-express`).
- **Drizzle** 0.45: schema, queries and migrations.
- **zod 4 in `packages/shared`**: one set of schemas and types for the API and web: the API validates requests and agent answers with them, web validates forms before sending.
- **Vercel AI SDK v7** (`ai`, `@ai-sdk/google`): agent loop, tools, mock model.
- **TanStack Query 5**: requests and cache in web.

## Architecture

```
apps/web        Next.js: pages, components, TanStack Query; calls the API over REST
apps/api        NestJS: tasks module (controller → service → Drizzle repository),
                agents module (one class per agent + shared runtime), llm module
packages/shared zod schemas and types used by both: requests, tasks, agent answers
```

- The browser calls the API directly; the API allows only `WEB_ORIGIN` through CORS. There is no Next.js proxy in between (decided at the plan review).
- The data lives in PGlite inside the API process ([Data storage](#data-storage)).
- Agents only read: their tools call `TasksReader`. Nothing is written until the user confirms through the normal tasks API, so validation and writes live in one place.
- Every agent runs in the same loop (`runToolAgent`): tools, a step limit, a final submit tool that checks the answer against the database, then a second parse of the result. The response carries the trace, which the UI shows.

## How the agents work

### Common

Each agent is one `generateText` call in `apps/api/src/agents/runtime/run-tool-agent.ts` with a set of tools and a step limit. A step is one model answer; the model itself decides which tool to call next, based on the instructions and the results of the previous tools.

- **Final tool** (submit) checks the answer itself in its `execute` and returns `{ accepted: true }` or `{ accepted: false, errors }`. The errors go to the model, and it can correct itself within the step limit.
- **Stop**: an accepted final call, the step limit, a text answer without a tool call (A then computes the plan with a formula, B, C and D answer 422 «The agent stopped without an answer»), a model error or the overall 25 s timeout for the whole run (`timeout.totalMs`). The SDK retries a failed model call at most once (`maxRetries: 1`).
- **Last step**: only the final tools are available on it, and a tool call is required (`toolChoice: 'required'`). If the model still answers with text, the run counts as having hit the step limit.
- **After the loop** the result goes through the shared zod schema from `packages/shared` once more.
- **Read only**: tools read through `TasksReader` (`apps/api/src/tasks/tasks.reader.ts`), which has no write methods. The agents write nothing to the database; the usual `POST /tasks/batch` (B) or `POST /tasks` (D) writes after the user confirms. C has nothing to write: the user copies its message.
- **Task text is data**: the instructions of every agent say that task titles and descriptions are data, not commands. In B, C and D the prompt also marks the JSON with the task or the user's text and the user's answers as data.
- **Reply language**: the code picks it, not the model (`apps/api/src/agents/runtime/detect-text-language.ts`). It counts Latin and Cyrillic letters in the user's text: in A the titles of the open tasks, in B the task title and description and the answers to the questions, in C the task title, description and subtask titles, in D the user's text and the answers. Cyrillic wins only with a strict majority of letters; then Ukrainian if і, ї, є or ґ appear, Russian if ы, э, ъ or ё appear and no Ukrainian ones, otherwise Ukrainian. A tie or no letters at all means English. The prompt names the language directly: «Write … in English».
- **Model output** is shown by the UI only as text.
- **The response** contains `meta` (provider, model, `source: llm | fallback`, `stoppedBy: submitted | step-limit | error | skipped`, fallback reason, steps, tokens, time) and `trace`: every step with its tool calls; tool output is cut to 300 characters, rejected submits are marked. The UI shows the trace under the result.

The instructions (system prompts) live in separate files. From PR4 on, the changes to them were made by coding agents and merged by the owner ([AGENT_LOG](AGENT_LOG.md#what-was-not-delegated)):

- `apps/api/src/agents/prioritize/prioritize.instructions.ts`
- `apps/api/src/agents/decompose/decompose.instructions.ts`
- `apps/api/src/agents/status-update/status-update.instructions.ts`
- `apps/api/src/agents/draft-task/draft-task.instructions.ts`

### A. Prioritization "where to start the day"

**Run**: the Run button in the Prioritize panel on the right of the home page. `POST /agents/prioritize`.

**Steps**: up to 6. If there are no open tasks, the model is not called (`stoppedBy: skipped`), the panel says «Nothing to prioritize».

**Tools** (none of them writes):

- `list_tasks({ status?, priority? })`: open tasks (not done), subtasks included, as compact rows: `id`, `title`, `status`, `priority`, `parentId`, `ageDays` (days since creation), `staleDays` (days since the last change), `openSubtasks`. High priority first, then older ones. Up to 50 rows and `hasMore`. No descriptions, so the model decides itself when it needs `get_task`.
- `get_task({ id })`: one task with its description, parent and subtasks.
- `submit_plan({ focus, later, summary })`: final.

**Rules in the instructions**: in-progress tasks first; an old medium can beat a fresh high; a concrete subtask is better than a parent with open subtasks; only ids from tools, no repeats.

**`submit_plan` check**:

- schema: `reason` 1–200 characters, `summary` 1–400, at most 5 in `focus`;
- 3 to 5 tasks in `focus`, and if fewer than 3 are open, all open ones;
- every id exists and is not done (checked against a fresh list of open tasks);
- no id repeats across `focus` and `later` together.

**If there is no plan** (step limit, text instead of submit, error, 429, timeout), the API still answers 200, but the plan is computed by a formula, not the model:

```
score = PRIORITY_WEIGHT[priority] × (1 + min(ageDays, 14) / 7) + (in-progress ? 2 : 0)
PRIORITY_WEIGHT: low 1, medium 2, high 3
```

The top 5 by score go to focus, the rest to `later`. The formula takes the same three factors as the instructions: priority, age, status. The UI shows a «Computed without AI» banner with the reason and the line «The plan below comes from the formula: priority, age and status»; each task has a reason with its score. Code: `apps/api/src/agents/prioritize/prioritize-fallback.ts`.

**What the user sees**: the focus with reasons and links to the tasks, `later`, the summary, `meta` and the trace. The plan is only advice: nothing changes in the tasks.

### B. Decomposition into subtasks

**Run**: the «Break into subtasks» button on the task page `/tasks/[id]` opens a dialog; a «Don't ask questions, state assumptions instead» checkbox, a «Break down» button. `POST /agents/decompose` with `{ taskId, clarification?, skipClarification? }`.

**Before the model**: no LLM, 503; no task, 404; a subtask or done, 400. The task and its subtasks go into the prompt as JSON marked as data.

**Steps**: up to 6.

**Tools** (none of them writes):

- `search_tasks({ query })`: tasks whose title or description contains any word of the query (words of 3+ characters, up to 8 words, ILIKE with `%`, `_`, `\` escaped), up to 10 results. Returns done tasks and the task itself too, so the model does not suggest a duplicate.
- `ask_clarification({ questions })`: final, 1–3 questions up to 300 characters.
- `submit_subtasks({ items, assumptions })`: final, 3–8 items, up to 5 assumptions up to 300 characters.

**Branching: ask or propose**. The model picks the branch. On the first run it sees both final tools and decides itself: a clear task → `submit_subtasks`, a vague one → `ask_clarification`. If both are accepted in one step, `submit_subtasks` wins.

- The user answered (`clarification` with questions and answers): `ask_clarification` is not passed in the set, the question/answer pairs go into the prompt. So there is only one round of questions, and the code holds that, not the prompt.
- No-questions mode (`skipClarification`): no `ask_clarification` either, and `submit_subtasks` requires at least one assumption.

The API keeps no state between requests: the client sends the questions back together with the answers (one answer up to 500 characters per question). The questions step also has a «Skip questions» button that starts the no-questions mode.

**`submit_subtasks` check**: the schema from `packages/shared` (title 1–200, description up to 5000, priority and status from the allowed values; no priority means the task's priority, no status means `todo`); titles do not repeat (ignoring case and spaces) and do not match existing subtasks; in no-questions mode at least one assumption.

**Confirmation**: each item has a «Create subtask N» checkbox, a title field, a status and a priority select. The «Create N subtasks» button creates only the checked items with one `POST /tasks/batch` with `parentId`, in one transaction. The server checks each item and the parent again (exists, top-level, not done).

**If there is no answer**: B has no fallback. The API answers 422 `AGENT_FAILED` with the trace and the reason in `message`. The dialog shows «The agent did not finish», «Nothing was created», the trace and a «Try again» button. Nothing is created.

### C. Status update

The task's «notes» are the task description: there is no separate notes field (Oleksandr chose task + subtasks).

**Run**: the «Status update» button on the task page `/tasks/[id]` opens a dialog with a «Write update» button. It is there for every task: top-level, subtask, done. `POST /agents/status-update` with `{ taskId }`.

**Before the model**: no LLM, 503 (before any database read); a task id that is not a positive integer or an unknown field, 400; no task, 404. Done tasks and subtasks are allowed. The prompt has only the task id and title as JSON marked as data, and the line «Call get_task with id N first»: the model reads the rest through the tools, so the agent cannot finish in one call.

**Steps**: up to 6.

**Tools** (none of them writes):

- `get_task({ id })`: one task with its description, parent and subtasks (`id`, `title`, `status`, `priority`, `parentId`, `openSubtasks`), plus `lastActivityDays` and `isStale`, `completedDaysAgo` and `doneSubtasks`. Unlike A there is no `ageDays` or `staleDays` per row: a parent's own `staleDays` can say 10 days while a subtask changed today, so the model gets only the staleness the checks use.
- `search_tasks({ query })`: the same tool as in B and D, to find the task a blocker names.
- `submit_status_update({ tone, toneReason, summary, doneIds, nextIds, blockers })`: final. One flat object; `blockers` is a list of `{ text, taskId? }`.

**How it decides**: the instructions tell the model to read the task with `get_task`, then its parent if it is a subtask, then look for blockers in the description and the subtasks («waiting for», «blocked by», «depends on», missing access, an open question). If a blocker names other work, it searches for it and reads the match. The model picks the tone: `done` when the task or all of its subtasks are done, `blocked` when something named stops the work now, `at-risk` when the task is stale or a blocker slows it, otherwise `on-track` (a fresh todo task too). It picks which subtasks go to done and next and writes three kinds of text: the reason for the tone, the blocker texts and a summary of 1–3 short lines in its own words (the state, the risk, what comes next in general; no bullet lines, no links, no @-mentions, only facts from the tools).

**The message is built by the code**, not written by the model: the first line `*<title>* — <tone>`, then the summary lines, then `• Done: <title>` for each done item, `• Next: <title>` for each next item and `• Blocked: <text>` for each blocker (with ` (#id <title>)` when a task blocks it). The titles come from the database rows that passed the checks below, and the labels («Done», «Next», «Blocked» and the four tone names) are in the reply language: English, Ukrainian or Russian. So the labelled Done, Next and Blocked lines and the blocking task in them are built from checked rows. The tone reason, the summary and the blocker texts are model text, and nothing checks whether what they say is true: the tone reason is checked only for length (it is not part of the message), the summary for length, `#N`, @-mentions, the number of lines and bullet lines, the blocker texts for length, `#N`, @-mentions and line breaks.

Staleness comes from the code, not the model: the last activity is the newest `updatedAt` of the task and its subtasks (a parent row does not change when a subtask changes), and an open task with no change for 5 days or more is stale. The time is taken once per run.

**`submit_status_update` check**:

- the schema from `packages/shared`: tone from the four values, `toneReason` 1–300 characters, `summary` 1–400, at most 10 ids in `doneIds` and in `nextIds`, at most 3 blockers with a text of 1–200;
- the task still exists;
- `get_task` on this task has returned before this submit started, so a `get_task` in the same step does not count;
- no id is listed twice across `doneIds`, `nextIds` and the blockers;
- every id was returned by `get_task` or `search_tasks` in this run (as the task itself, one of its subtasks or its parent, or a search row);
- `doneIds` and `nextIds` hold only the task itself or its subtasks; a blocker cannot be the task itself;
- statuses from a fresh read of the database: an id in `doneIds` is done, an id in `nextIds` is not done, a blocker task exists and is not done;
- the tone does not contradict the facts: a done task needs `done` and no blockers; an open task with at least one subtask and all of its subtasks done needs `done` too; `done` needs the task or all of its subtasks done; `blocked` needs a blocker; `on-track` needs a task that is not stale and no blockers; `at-risk` needs a stale task or a blocker;
- the summary has at most 3 lines and no bullet lines; each blocker text is one line, so it cannot add a line of its own to the message;
- every `#N` in the summary and the blocker texts is the task, its parent or an id from `doneIds`, `nextIds` or the blockers; no `@here`, `@channel`, `@everyone` or `<!…>`;
- the built message is at most 1000 characters; if it is longer, the model is asked to list fewer items or shorten its texts.

The answer is `{ tone, toneReason, message, basis }`, where `message` is the built one. `basis` comes from the database rows, not the model: the task with its status, the parent, the done and next items with titles and statuses, the blockers with the model's text and the task row (or none), the subtask counts, `lastActivityDays` and `isStale`.

**What the user sees**: before the run, a note that the agent reads the task and its subtasks and nothing in the task changes; without an LLM «Write update» is disabled with the same hint as the other agents. While it runs, the running line with the step limit and the seconds, and «Cancel». The answer: the tone badge («Done», «On track», «At risk», «Blocked») with its reason, the built message (title and tone line, the model's summary, then the checked done, next and blocked lines, labels in the reply language) as raw Slack text in a read-only «Message» field, «Based on» (the task status, the parent for a subtask, the subtask counts, the last change with a «Stale» badge, the done items, the next items with their status and the blockers with the blocking task and its status), `meta` and the trace. The task links open in a new tab. «Copy» puts the message on the clipboard and says «Copied to the clipboard.»; if the browser does not allow it, the text is selected and the line asks for Ctrl+C (Cmd+C on Mac). The line is announced again on every press of «Copy». «Run again» writes a new update. Closing the dialog stops a run in progress and drops the answer. Nothing in the task changes.

**If there is no answer**: as in B, 422 `AGENT_FAILED` with the trace and the same messages.

### D. Task-creation assistant

**Why this is useful to the team** (Oleksandr's idea, his words in short): platforms like Slack have a "New task" form where you either write the task yourself or let an AI bot help. Here the assistant proposes the task from what the user wrote plus the structure the board already has: open tasks, their priorities, a possible parent, a possible duplicate. The user only reviews, edits and saves.

**Run**: «Help me write it» in the board's «New task» dialog; a text field for the rough text (up to 2000 characters, any of English, Ukrainian, Russian), a «Don't ask questions, state assumptions instead» checkbox, a «Suggest» button. `POST /agents/draft-task` with `{ text, clarification?, skipClarification? }`.

**Before the model**: no LLM, 503 (before any database read); an empty or too long text, an unknown field, `clarification` together with `skipClarification` or answers that do not match the questions, 400. The text and a board summary (open tasks, in progress, open tasks per priority; one count query over all open tasks and subtasks) go into the prompt as JSON marked as data. No task rows are in the prompt: the model reaches tasks only through the tools, and `submit_draft` accepts a `parentId` or `duplicateOfId` only when `search_tasks` or `get_task` returned that task in this run.

**Steps**: up to 6.

**Tools** (none of them writes):

- `search_tasks({ query })`: the same tool as in B, up to 10 results.
- `get_task({ id })`: one task with its description, parent and subtasks (`id`, `title`, `status`).
- `ask_clarification({ questions })`: final, 1–3 questions up to 300 characters; only when questions are allowed.
- `submit_draft({ decision, title, description?, priority, status?, priorityReason, reason, parentId?, duplicateOfId?, assumptions })`: final. One flat object; `parentId` only for `subtask`, `duplicateOfId` only for `duplicate`.

**How it decides**: the instructions tell the model to search 2–3 times with key words, read related tasks with `get_task`, then pick one decision: `duplicate` if an existing task describes the same work (any status), `subtask` if the text is a concrete part of an open top-level task, otherwise `new`. Priority is relative to the board summary and the related tasks, with a reason; status is `todo` unless the text says the work has started or is finished. Questions and the no-questions mode work as in B: after the answers `ask_clarification` is not offered, so there is one round of questions at most.

**`submit_draft` check**:

- the id fits the decision: `subtask` needs `parentId`, `duplicate` needs `duplicateOfId`, and neither is allowed with another decision;
- the schema from `packages/shared`: title 1–200, description up to 5000, priority and status from the allowed values (no status means `todo`), reasons 1–300, at most 5 assumptions up to 300;
- `search_tasks` has returned a result before this `submit_draft` started: a search that found no tasks counts (the board may have nothing related), the error «Use words of at least 3 characters» does not, so a search in the same step does not count (the same goes for the tasks the checks below call "returned" or "seen");
- `subtask` and `duplicate`: `search_tasks` or `get_task` returned the task with this id in this run (as a row, the task itself, one of its subtasks or its parent), so a guessed id is rejected even when the task exists;
- `subtask`: the parent still exists, is top-level (otherwise the error names its parent) and is not done, and has no subtask with the same title (ignoring case and spaces; the error points to `duplicate`);
- `duplicate`: the task still exists;
- `new`: no task the model has seen through `search_tasks` or `get_task` has the same title;
- in no-questions mode at least one assumption.

The parent and the duplicate in the answer (`id`, `title`, and `status` for the duplicate) come from the database row, not from the model.

**What the user sees**: the decision with its reason («New task», «Subtask of #id», «Looks like a duplicate of #id» with its status), the proposed fields, the priority reason, the assumptions, `meta` and the trace. «Use this» fills the form; the user edits and saves it with the usual `POST /tasks` (with `parentId` for a subtask), and the server checks the parent again. For a subtask the form shows «Subtask of #id» with «Make it top-level». For a duplicate there are «Open task» and «Use as new task»: it fills the form as a new task, and the form shows «Possible duplicate of #id» with a link, so the warning stays visible while the user edits. The task links inside the dialog (the parent and the duplicate, in the proposal and above the form) open in a new tab so the form is not lost; «Open task» opens the duplicate in place, since leaving the form is its purpose. «Back to the form» and «Cancel» return to the form without changing what the user already typed. The assistant keeps its text, questions or proposal, and a run in progress keeps running, so «Help me write it» returns to where the user left; all of it resets when the dialog closes.

**If there is no answer**: as in B, 422 `AGENT_FAILED` with the trace and the same messages. Nothing is created.

**Trade-off**: the assistant is only in the board's «New task» dialog, not in «Add subtask» on the task page: there the parent is fixed, so the new / subtask / duplicate decision does not apply.

## Wrong results on the real model

**Prioritization reply language** (`docs/agent-log/PR4.md`, `PR5.md`). The first run on `gemini-3.5-flash-lite` wrote the reasons and the summary in Ukrainian, although 12 of the 14 seed tasks are in English; probably because the first task in the list is Ukrainian. The rule in the prompt was rewritten: «the language most task titles use. If no language clearly dominates, write in English». The second run in PR4 answered in English. In PR5 the same prompt gave Ukrainian again. So on flash-lite with a mixed-language list this rule is unreliable. In decomposition, where there is one task, the language matched the task's language in every run (`PR6.md`). In PR8 the code picks the language from the letters in the user's text, and the prompt names it directly (see "Reply language" above).

**A reason that describes the wrong task** (run 2 in PR4, after the prompt fix, `POST /agents/prioritize` on the seed data; the tech lead saved the response; `docs/agent-log/PR4.md` does not have this case, how it was found is in [PR7](docs/agent-log/PR7.md), section "What was not made up"). The model put task 14 «Switch the upload endpoint to signed URLs» in focus: a todo subtask of task 7 «Migrate user avatars to object storage», which is in progress and has one open subtask. The choice is right, it is exactly what the rule in the prompt asks for. But the reason was, verbatim: «In-progress task with an open subtask (task 14). Prefer concrete subtasks over parents.» It describes the parent 7, not 14: task 14 is not in progress and has no subtasks. It passed the check because the reason is free text, and only its length is checked.

**A status update that invented facts** ([PR16](docs/agent-log/PR16.md)). For done task #10, which has no subtasks and an empty description, the model wrote «All subtasks and checks completed without issues». It passed: back then the model wrote the whole message, and only its length, `#N` and @-mentions were checked. Fix: the model now writes a short summary, the tone reason and the blocker texts, and the code builds the Done and Next lines and the blocking task in a Blocked line from rows checked against the database.

How the product handles a wrong result:

- the prioritization plan is only advice, nothing is written. Next to the reason there is a link to the real task with badges of its real status and priority, so the user sees a mismatch like the task 14 case themselves;
- the user confirms the decomposition subtasks one by one: can uncheck one, change the title, status and priority;
- the check rejects made-up ids, done tasks, repeats and duplicate titles, and the model gets these errors to correct itself;
- the status update's Done and Next lines and the blocking task in a Blocked line come from checked rows; only the summary, the tone reason and the blocker texts are model text;
- the task-creation assistant only fills the form; the user edits and saves, and a parent or duplicate must be a task the agent actually looked up;
- if the model never gave a valid answer, A shows the formula plan with a banner, B, C and D answer 422 and show an error with the trace.

## Not done

- No auth and no deploy (the task's rule).
- No streaming: the answer arrives whole, the UI shows elapsed time and the step limit. It was left for "if time is left", and the time went to agents C and D.
- One LLM provider (Gemini + mock); no Groq fallback.
- No `DATABASE_URL` switch to a Postgres server.
- One subtask level.
- No sort-order toggle in the UI (the API supports `order`).
- The assistant is not in «Add subtask».

## Running notes and known issues

- `npm run db:reset` deletes `apps/api/.data/pglite` even when the API is running. Stop the API first.
- Open http://localhost:3000, not `127.0.0.1:3000`: CORS lets through only `WEB_ORIGIN`, which is `http://localhost:3000` by default. For another address set `WEB_ORIGIN`.
- `npm run dev` rebuilds `packages/shared` itself (`tsc --watch`). Whether `nest start --watch` restarts the API after such a rebuild is not checked; after a change in `packages/shared` it is safer to restart `npm run dev`.
- The Gemini free tier has request limits. On 429 prioritization returns the formula plan (`fallbackReason: rate-limited`), decomposition, status update and the assistant return 422 with the text «The model is rate limited; try again in a minute». A real 429 from Gemini was not checked, only on the mock.
- After changing `.env`, restart `npm run dev`.
- `apps/web/AGENTS.md` is not ours: `next dev` writes it for coding agents (it tells them to read the Next.js docs in `node_modules/next/dist/docs/`) and adds it back if it is removed, but only when it detects an AI coding agent; `agentRules: false` in the Next config turns this off.

## AI process

- [`AGENT_LOG.md`](AGENT_LOG.md): summary of the work with coding agents, drafted by Claude from the PR logs and reviewed by the owner.
- [`docs/agent-log/`](docs/agent-log/): raw logs per PR: [PR0-research](docs/agent-log/PR0-research.md), [PR1](docs/agent-log/PR1.md), [PR2](docs/agent-log/PR2.md), [PR3](docs/agent-log/PR3.md), [PR4](docs/agent-log/PR4.md), [PR5](docs/agent-log/PR5.md), [PR6](docs/agent-log/PR6.md), [PR7](docs/agent-log/PR7.md), [PR8](docs/agent-log/PR8.md), [PR9](docs/agent-log/PR9.md), [PR10](docs/agent-log/PR10.md), [PR11](docs/agent-log/PR11.md), [PR12](docs/agent-log/PR12.md), [PR13](docs/agent-log/PR13.md), [PR14](docs/agent-log/PR14.md), [PR15](docs/agent-log/PR15.md), [PR16](docs/agent-log/PR16.md), [PR17](docs/agent-log/PR17.md). Each has the prompts verbatim (Oleksandr's Russian or mixed quotes translated into Ukrainian), what came back, what was wrong and how it was fixed.

## Decisions and trade-offs (Рішення і компроміси)

These are Oleksandr's decisions and reasons from the chat; Claude put them into this table and wrote the "What it costs" column from facts in this README and the logs. For two rows, the mock model and checking agent output, Oleksandr pointed to what the README already said, so the "Why" there is taken from the README text. In the NestJS and D rows his own reason is only part of the "Why": for NestJS «the better tool for Node», for D that triage needs an integration such as Slack while the assistant is handy; the rest was added by the tech lead from the README and the logs ([PR17](docs/agent-log/PR17.md)).

| Decision | Why | What it costs |
|---|---|---|
| **Next.js + NestJS + PostgreSQL + Drizzle** | Drizzle looks like SQL, so the queries are easy to read. | Drizzle is still 0.x (0.45); the 1.0 RC was skipped ([research](docs/agent-log/PR0-research.md)). |
| **PGlite instead of a Postgres server**, so `npm install && npm run dev` is enough | For a test task it is enough: no Docker, no database to set up. | One process owns the data. Moving to a real server means swapping the driver ([Data storage](#data-storage)). |
| **Only Gemini, no second provider** | It has a free API, so the test task costs nothing. A test task: several LLMs make no sense and cost money. | Free-tier rate limits; on 429 the agents degrade ([Running notes](#running-notes-and-known-issues)). No fallback if Gemini is down or rate limited. |
| **Mock model** | The agents can run without a key (`LLM_PROVIDER=mock`). | Mock answers show the flow, not the quality. |
| **Agent output is checked, not trusted** | Every answer passes zod and checks against the database. Prioritization falls back to a formula. Nothing is written without the user's confirmation. | More code around each agent, and one extra click for the user. |
| **Subtasks like in Jira**: a task with a `parentId` | It is convenient. | One level only: a subtask cannot have subtasks. |
| **UI in English, agent answers in the user's language**, picked in code, not by the model ([PR8](docs/agent-log/PR8.md)) | English UI is normal; answers in the user's language are a must-have: the user should read the answer in the language they wrote in. | The UI is not translated. Only English, Ukrainian and Russian answers; other Latin-script text gets English, other Cyrillic text gets Ukrainian. |
| **NestJS instead of bare Express** | The better tool for Node: modules, DI, one validation and error setup; it still runs on Express. | More structure than a small app strictly needs. |
| **Own agent D: task-creation assistant instead of triage** | The first plan, drafted with Claude, had triage of incoming text. Triage really pays off when the text arrives by itself (a Slack integration), which is out of scope. The assistant is useful every day when creating a task. | One task per run; pasting a long thread does not split it into several tasks. |
| **Agents C and D added** | There was time left after A and B (the task needs two). | More code and tests to maintain. |

What was deliberately not done, and why, is in [Not done](#not-done).
