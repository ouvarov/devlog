# PR0 — research and design (2026-11-25 – 2026-11-26)

Raw material for `AGENT_LOG.md`. Oleksandr's prompts in Ukrainian are quoted verbatim, as they are.

Oleksandr's chat quotes that were in Russian or mixed Russian and Ukrainian are translated into Ukrainian.

## Tools

| Role | What it is | Model |
|---|---|---|
| Tech lead | main Claude Code session as tech lead, following the `harness-build` process from Oleksandr's own harness (his private harness repo) | Opus |
| Researcher | `general-purpose` sub-agent with web search | Opus |
| Architect | `architect` sub-agent from the harness, read only; skills attached: `code-style-backend`, `code-style-frontend`, `nest-architecture-review`, `nest-domain-model-review` | Opus |
| Plan reviewer | sub-agent following the BMAD workflow `bmad-review-adversarial-general` | Opus |

The agents ran one at a time: the laptop has little RAM (1.9 GB free).

## Prompts

Task statement to the tech lead:

> ну давай будемо це фільтрувати, але як ти кажеш
> Так, тепер задача: зроби повний ресерч по задачі
> Стек — Next і Nest (Nest беремо, бо це кращий інструмент для Node), база Postgres і ORM Drizzle, бо він краще читається
> по AI-агентах робимо на безкоштовних API, тобто Gemini, і зроби ресерч по лібі, що в артефакті, дуже цікава
>
> і, так як робимо ресерч, запускаємо сабагентів, архітектора точно, тімліда, до речі, в моїх харнесах вони є, харнеси в репо claude_agents, і подумай, що ще буде корисно, також у claude_agents є BMAD, там багато корисного

(In English: "ok, let's filter it, but the way you say. So now the task: do full research on the task. Stack: Next and Nest (we take Nest because it is the better tool for Node), database Postgres and ORM Drizzle because it reads better. For the AI agents we use free APIs, i.e. Gemini, and research the library in the artifact, very interesting. And since we are doing research, we launch sub-agents, the architect for sure, the team lead, by the way they are in my harnesses, the harnesses are in the claude agents repo, and think what else would be useful, claude agents also has BMAD, there is a lot of useful stuff there.")

Starting the plan review:

> bmad-review-adversarial-general прогони через це ще

(In English: "run it through this too".)

The tech lead turned the task statement into a brief (`BRIEF.md`) and a separate task for each sub-agent. The agents got files, not a retelling of the conversation. The reviewer was not given the tech lead's opinion, so it read the plan from a clean context.

## What came out

1. **Research** (`research/tech-research.md`): AI SDK 7 (ESM, Node ≥22, renamed APIs `isStepCount`, `instructions`, `onStepEnd`), agent loop through `generateText` + tools + `stopWhen`, free Gemini `gemini-3.5-flash-lite`, Nest 12 ESM only, Drizzle 0.45 stable while 1.0 is still RC, PGlite instead of a separate Postgres.
2. **Design** (`DESIGN.md`): the agents only read and return a proposal, writing happens after the user confirms; the submit tool validates the answer, and the model corrects itself within the step limit; 7 PRs in about 8 hours.
3. **Plan review**: 17 findings, 13 accepted, 1 deferred, 3 decided by Oleksandr.

## Where the agent was wrong and how it was noticed

| What happened | Who noticed | What changed |
|---|---|---|
| The tech lead pulled the previous HOLYWATER test task (video-agent) from memory | Oleksandr: «це нове тестове по HOLYWATER» (this is the new HOLYWATER test task) | A separate memory note about the new task |
| The tech lead described a PR review at a stage when there was no code yet | Oleksandr: «так тут ревʼюїти нічого))» ("there is nothing to review here") | Only the design review was kept at the plan stage |
| The first plan said "Gemini 2.5 is shut down on 1 December 2026" | Researcher: that is the earliest date, and only for `2.5-pro` and `2.5-flash` | Default model `gemini-3.5-flash-lite`, and for a reason, not because of the date: 2.5 cannot combine tools and structured output |
| The research named package versions | The tech lead did not take it on trust and checked `npm view ai`, `drizzle-orm`, `@nestjs/core` | The versions matched |
| The architect's plan did not fit the budget: AGENT_LOG and README were not in the estimate, really 11–12 hours | Adversarial reviewer | Scope A + B + docs, C cut with an explanation, D only if time is left |
| A clean clone without `.env` failed completely: the API does not start without a key, and `concurrently -k` kills web too | Adversarial reviewer | The API starts without a key, the agents answer 503, CRUD works |
| In the decompose contract the server got the clarification answers without the questions themselves | Adversarial reviewer | Contract `clarification: { questions, answers }` |

## What was not delegated to agents

Oleksandr set the task himself:
- stack: Next.js, NestJS (the better tool for Node), Postgres, Drizzle (reads better), free Gemini;
- launching sub-agents: architect, tech lead, useful parts of BMAD;
- adversarial review of the plan.

Oleksandr made the decisions, the agents only offered options:
- PGlite only, no separate Postgres server (the research proposed PGlite);
- Gemini only, not several providers, because the task does not require it, other providers if there is time;
- UI language English, the agents answer in the user's language;
- deleting and closing a parent task as in Jira;
- the user sets the status of new tasks, `todo` (backlog) by default, the agent always asks at the confirmation step;
- the agents' system prompts: a coding agent writes the draft, Oleksandr edits the final version.

Oleksandr approved, but the architect proposed:
- the fallback formula for agent A; the "why" explanation will be in the README.
