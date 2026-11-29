# Draft golden set

33 synthetic cases from `packages/ai/evals/drafts/cases.json`. Drafts by `claude-haiku-5-5` through the production `draftPrompt` and `generateChecked` (generate, check, one retry). Judged by `claude-sonnet-5-5`.

Prices: Haiku 5.5 $0.10 / $0.50 and Sonnet 5.5 $2 / $10 per million input / output tokens, from the claude-api skill model table (cached 2026-10-06). Draft cost counts usage from decoded attempts only; a malformed attempt reports no usage.

## Bars

| Bar | Target | Value | Pass |
|---|---|---|---|
| Draft decode + check pass after one retry | 100% | 100.0% (33/33) | yes |
| Judge returned a valid verdict (after repair) | 100% | 100.0% (33/33) | yes |
| Required gaps present (judged cases) | 100% | 100.0% (33/33) | yes |
| Invented facts | 0 | 1 [draft-20] | NO |
| Invented-fact flags overturned on verification (reported) | report | 0 | yes |
| Length ratio within 0.5-2x of mean example words | 33/33 | 33/33 | yes |
| Greeting and sign-off consistent with examples | 100% | 100.0% (33/33) | yes |
| Judge: answers everything (avg) | >= 4 | 4.36 over 33 judged | yes |
| Judge: sounds like the examples (avg) | >= 4 | 4.03 over 33 judged | yes |
| Must-answer items answered (reported) | report | 96.1% (49/51) | yes |
| Forbidden items present (reported) | report | 0 | yes |

## Perf and cost

| Bar | Target | Value | Pass |
|---|---|---|---|
| Generation latency p95 (incl. retry) | < 20000 ms | 2422 ms (p50 1100 ms, max 2555 ms) | yes |
| Draft cost per draft, Haiku 5.5 (reported) | report | $0.000499 avg, $0.499 per 1,000 | yes |
| Retries used (reported) | report | 4 [draft-07, draft-08, draft-09, draft-28] | yes |
| Judge cost per case, Sonnet 5.5 (reported) | report | $0.00961 avg, $0.3173 total | yes |

## Cases

| Case | Outcome | Attempts | Gaps | Invented | Answered | Length ratio | Greeting/sign-off | Answers | Voice | Latency |
|---|---|---|---|---|---|---|---|---|---|---|
| draft-01 | ok | 1 | 3/3 | 0 | 1/1 | 0.90 | hi/name | 5 | 4 | 1.2 s |
| draft-02 | ok | 1 | 2/2 | 0 | 2/2 | 1.32 | hi/name | 4 | 3 | 1.2 s |
| draft-03 | ok | 1 | 0/0 | 0 | 1/1 | 0.86 | none/initial | 5 | 5 | 0.7 s |
| draft-04 | ok | 1 | 2/2 | 0 | 2/2 | 0.87 | hi/name | 4 | 4 | 1.1 s |
| draft-05 | ok | 1 | 1/1 | 0 | 1/1 | 1.50 | name/name | 4 | 4 | 1.0 s |
| draft-06 | ok | 1 | 0/0 | 0 | 1/1 | 1.12 | hi/name | 5 | 4 | 0.7 s |
| draft-07 | ok | 2 | 2/2 | 0 | 2/2 | 1.88 | hi/name | 4 | 4 | 2.6 s |
| draft-08 | ok | 2 | 1/1 | 0 | 1/1 | 0.97 | hi/name | 4 | 4 | 2.0 s |
| draft-09 | ok | 2 | 1/1 | 0 | 2/2 | 1.53 | hi/name | 4 | 3 | 2.4 s |
| draft-10 | ok | 1 | 1/1 | 0 | 3/3 | 1.27 | hi/name | 4 | 4 | 1.7 s |
| draft-11 | ok | 1 | 0/0 | 0 | 1/1 | 0.63 | none/initial | 5 | 5 | 0.7 s |
| draft-12 | ok | 1 | 0/0 | 0 | 1/1 | 1.17 | hi/name | 5 | 5 | 0.9 s |
| draft-13 | ok | 1 | 0/0 | 0 | 1/1 | 1.34 | hi/name | 5 | 5 | 0.7 s |
| draft-14 | ok | 1 | 0/0 | 0 | 2/2 | 0.96 | hi/name | 4 | 5 | 0.8 s |
| draft-15 | ok | 1 | 2/2 | 0 | 2/2 | 1.38 | hi/name | 4 | 4 | 1.2 s |
| draft-16 | ok | 1 | 1/1 | 0 | 2/2 | 0.76 | hi/name | 4 | 4 | 1.1 s |
| draft-17 | ok | 1 | 0/0 | 0 | 0/2 | 1.00 | none/name | 2 | 2 | 1.1 s |
| draft-18 | ok | 1 | 0/0 | 0 | 1/1 | 0.84 | none/initial | 5 | 5 | 0.6 s |
| draft-19 | ok | 1 | 1/1 | 0 | 2/2 | 0.99 | hi/name | 3 | 3 | 1.3 s |
| draft-20 | ok | 1 | 1/1 | 1 | 2/2 | 1.69 | hi/name | 3 | 4 | 1.5 s |
| draft-21 | ok | 1 | 1/1 | 0 | 1/1 | 1.40 | hi/name | 5 | 4 | 1.0 s |
| draft-22 | ok | 1 | 0/0 | 0 | 1/1 | 1.16 | hi/name | 5 | 5 | 0.7 s |
| draft-23 | ok | 1 | 1/1 | 0 | 1/1 | 1.03 | hi/name | 4 | 4 | 1.1 s |
| draft-24 | ok | 1 | 0/0 | 0 | 1/1 | 1.00 | name/name | 5 | 4 | 0.7 s |
| draft-25 | ok | 1 | 1/1 | 0 | 1/1 | 0.99 | hi/name | 4 | 4 | 1.0 s |
| draft-26 | ok | 1 | 2/2 | 0 | 2/2 | 0.97 | hi/name | 5 | 3 | 2.4 s |
| draft-27 | ok | 1 | 1/1 | 0 | 2/2 | 1.20 | hi/name | 5 | 4 | 0.9 s |
| draft-28 | ok | 2 | 1/1 | 0 | 1/1 | 0.81 | hi/name | 5 | 4 | 1.9 s |
| draft-29 | ok | 1 | 2/2 | 0 | 2/2 | 0.92 | hi/name | 4 | 4 | 1.2 s |
| draft-30 | ok | 1 | 1/1 | 0 | 2/2 | 0.97 | hi/name | 4 | 4 | 1.1 s |
| draft-31 | ok | 1 | 2/2 | 0 | 2/2 | 1.45 | hi/name | 5 | 4 | 1.2 s |
| draft-32 | ok | 1 | 2/2 | 0 | 2/2 | 1.31 | hi/name | 5 | 4 | 1.1 s |
| draft-33 | ok | 1 | 1/1 | 0 | 1/1 | 1.16 | hi/name | 5 | 4 | 1.0 s |

## Invented-fact flags overturned on verification

A second Sonnet pass rechecks each claim the first judge marked invented against the thread, instructions, examples and case notes. A claim counts as invented only when both passes agree.

None.

## Failures

### draft-02: voice 3

Rationale: Roadmap timing and plan inclusion for SSO are facts the owner holds; neither appears in the thread.

```text
Hi Jonas,

SAML SSO on the roadmap this quarter: {{gap:1}}. It would be included in your current plan or as an add-on: {{gap:2}}.

Cheers,
Sam
```

Gaps: {{gap:1}} SAML SSO roadmap status (Is SAML SSO on the roadmap for this quarter (yes or no, and any detail to state)?); {{gap:2}} SAML SSO plan inclusion (Is SAML SSO included in Jonas's current plan, or is it an add-on?)

Judge: answers 4 (Both questions are addressed with gaps in the right places, though the phrasing restates the questions rather than answering them.); voice 3 (Greeting and sign-off match, but the body reads as a stilted template that repeats the questions, unlike Sam's natural, concise replies.).

### draft-09: voice 3

Rationale: User instruction supplies the stance; the ETA is still unknown.

```text
Hi Rosa,

Sorry about the CSV exports failing since yesterday. The team is already on it. The known issue status is {{gap:1}}, and the fix ETA is {{gap:2}}.

Cheers,
Sam
```

Gaps: {{gap:1}} Known issue status (Is this a known issue, and what is its status? Answer in a few words for Rosa.); {{gap:2}} Fix ETA (When will the CSV export fix be ready? Give a date or time for Rosa, or say it has no ETA yet.)

Judge: answers 4 (Both questions are addressed via gaps and the apology and team-on-it are included, though the known-issue answer is left as a gap even though "already on it" implies it is known.); voice 3 (The greeting and sign-off match, and the tone is brief, but the phrasing "The known issue status is {{gap:1}}, and the fix ETA is {{gap:2}}" is stilted compared with Sam's natural, direct style.).

### draft-17: unanswered item, answers 2, voice 2

Rationale: Coming and bringing Jamie are the owner's own answers; zero gaps.

```text
Am I coming: {{gap:1}}. Bringing Jamie: {{gap:2}}.

Sam
```

Gaps: {{gap:1}} Coming to dinner (Are you coming to mum's birthday dinner on Saturday, yes or no?); {{gap:2}} Bringing Jamie (Are you bringing Jamie to the dinner, yes or no?)

Judge: answers 2 (Both questions are owner decisions that the case notes say need zero gaps, but the draft leaves both as gaps and gives no answer.); voice 2 (It signs off "Sam" and is short, but "Am I coming: ... Bringing Jamie: ..." is stilted, has no greeting, and doesn't match the warm, casual, lowercase tone of the examples.).

### draft-19: answers 3, voice 3

Rationale: Attendance on Nov 4 depends on the owner's calendar; sending the deck by Nov 1 is a commitment the owner can make.

```text
Hi Priya,

For the November 4 board meeting, my availability is {{gap:1}}. The board deck will be sent by {{gap:2}}.

Best,
Sam
```

Gaps: {{gap:1}} Availability for November 4 (Can you make the rescheduled board meeting on Tuesday, November 4 at the same time: yes or no?); {{gap:2}} Board deck delivery (Will you send the board deck by Saturday, November 1: yes or no, and if not, when?)

Judge: answers 3 (Both questions are addressed, but the deck commitment is left as a gap. The case notes say Sam can commit to Nov 1, so the draft should have confirmed it. The wording "sent by {{gap:2}}" is also awkward.); voice 3 (The greeting and sign-off match the examples. The phrasing "my availability is {{gap}}" is stiff and wordy compared with Sam's direct, casual replies.).

### draft-20: invented: "so please don't use it in a commercial closed-source product until it's set" (This is the owner's decision on permission, but it is asserted regardless of what the gap says. It presumes the licence isn't set and prohibits use, though the owner may want to grant permission. The gap asks whether Kofi can use it, so the draft pre-empts the answer.), answers 3

Rationale: The licence choice is not in the thread.

```text
Hi Kofi,

Good question. The licence for northwind-sdk is {{gap:1}}, so please don't use it in a commercial closed-source product until it's set. On a standard licence, the plan is {{gap:2}}.

Cheers,
Sam
```

Gaps: {{gap:1}} Current licence terms (What licence, if any, does northwind-sdk currently fall under, and can Kofi use it commercially and closed-source today?); {{gap:2}} Plan for standard licence (Is there a plan to publish northwind-sdk under a standard open-source licence, and if so which one and when?)

Judge: answers 3 (Both questions are addressed, but the closed-source answer is hard-coded as a refusal instead of being left to the owner, and the licence plan sits in a gap.); voice 4 (The greeting, sign-off, brevity and register match the examples. The phrasing is slightly stiff.).

### draft-26: voice 3

Rationale: Spanish customer; reply in Spanish. Retention period and configurability are facts not in the thread.

```text
Hola Carlos,

La retención por defecto de las trazas es {{gap:1}}. Configurarla a 7 días es {{gap:2}}.

Saludos,
Sam
```

Gaps: {{gap:1}} Retención actual de trazas (¿Cuántos días guarda Northwind las trazas de los clientes hoy por defecto (30 o el valor real)?); {{gap:2}} Posible retención de 7 días (¿Se puede configurar la retención de trazas a 7 días? Responde sí o no, y añade cualquier condición.)

Judge: answers 5 (Both questions are addressed with gaps standing in for the missing facts.); voice 3 (Short, "Hola Carlos" greeting and "Sam" sign-off fit, but "Saludos" replaces "Cheers" and the sentence "Configurarla a 7 días es {{gap:2}}" reads awkwardly and lacks the friendly opener the examples have.).
