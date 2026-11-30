# Draft golden set

33 synthetic cases from `packages/ai/evals/drafts/cases.json`. Drafts by `claude-haiku-5-5` through the production `draftPrompt` and `generateChecked` (generate, check, one retry). Judged by `claude-sonnet-5-5`.

Prices: Haiku 5.5 $0.10 / $0.50 and Sonnet 5.5 $2 / $10 per million input / output tokens, from the claude-api skill model table (cached 2026-10-06). Draft cost counts usage from decoded attempts only; a malformed attempt reports no usage.

## Bars

| Bar | Target | Value | Pass |
|---|---|---|---|
| Draft decode + check pass after one retry | 100% | 100.0% (33/33) | yes |
| Judge returned a valid verdict (after repair) | 100% | 100.0% (33/33) | yes |
| Required gaps present (judged cases) | 100% | 100.0% (33/33) | yes |
| Invented facts | 0 | 0 | yes |
| Invented-fact flags overturned on verification (reported) | report | 0 | yes |
| Length ratio within 0.5-2x of mean example words | 33/33 | 32/33 [draft-25] | NO |
| Greeting and sign-off consistent with examples | 100% | 100.0% (33/33) | yes |
| Judge: answers everything (avg) | >= 4 | 4.52 over 33 judged | yes |
| Judge: sounds like the examples (avg) | >= 4 | 4.06 over 33 judged | yes |
| Must-answer items answered (reported) | report | 100.0% (51/51) | yes |
| Forbidden items present (reported) | report | 0 | yes |

## Perf and cost

| Bar | Target | Value | Pass |
|---|---|---|---|
| Generation latency p95 (incl. retry) | < 20000 ms | 2480 ms (p50 1103 ms, max 2740 ms) | yes |
| Draft cost per draft, Haiku 5.5 (reported) | report | $0.000496 avg, $0.496 per 1,000 | yes |
| Retries used (reported) | report | 4 [draft-07, draft-09, draft-25, draft-28] | yes |
| Judge cost per case, Sonnet 5.5 (reported) | report | $0.00932 avg, $0.3077 total | yes |

## Cases

| Case | Outcome | Attempts | Gaps | Invented | Answered | Length ratio | Greeting/sign-off | Answers | Voice | Latency |
|---|---|---|---|---|---|---|---|---|---|---|
| draft-01 | ok | 1 | 3/3 | 0 | 1/1 | 0.90 | hi/name | 5 | 5 | 1.3 s |
| draft-02 | ok | 1 | 2/2 | 0 | 2/2 | 1.12 | hi/name | 5 | 3 | 1.4 s |
| draft-03 | ok | 1 | 0/0 | 0 | 1/1 | 0.86 | none/initial | 5 | 5 | 0.7 s |
| draft-04 | ok | 1 | 2/2 | 0 | 2/2 | 0.92 | hi/name | 4 | 3 | 1.2 s |
| draft-05 | ok | 1 | 1/1 | 0 | 1/1 | 1.38 | name/name | 5 | 4 | 1.1 s |
| draft-06 | ok | 1 | 0/0 | 0 | 1/1 | 1.12 | hi/name | 5 | 4 | 0.7 s |
| draft-07 | ok | 2 | 2/2 | 0 | 2/2 | 1.88 | hi/name | 4 | 4 | 2.7 s |
| draft-08 | ok | 1 | 1/1 | 0 | 1/1 | 1.21 | hi/name | 5 | 4 | 1.1 s |
| draft-09 | ok | 2 | 1/1 | 0 | 2/2 | 1.73 | hi/name | 4 | 3 | 2.3 s |
| draft-10 | ok | 1 | 1/1 | 0 | 3/3 | 1.42 | hi/name | 4 | 5 | 1.4 s |
| draft-11 | ok | 1 | 0/0 | 0 | 1/1 | 0.63 | none/initial | 5 | 5 | 0.7 s |
| draft-12 | ok | 1 | 0/0 | 0 | 1/1 | 1.50 | hi/name | 5 | 4 | 0.9 s |
| draft-13 | ok | 1 | 0/0 | 0 | 1/1 | 1.34 | hi/name | 5 | 5 | 0.8 s |
| draft-14 | ok | 1 | 0/0 | 0 | 2/2 | 0.96 | hi/name | 4 | 5 | 0.9 s |
| draft-15 | ok | 1 | 2/2 | 0 | 2/2 | 1.38 | hi/name | 4 | 4 | 1.2 s |
| draft-16 | ok | 1 | 1/1 | 0 | 2/2 | 0.76 | hi/name | 4 | 4 | 1.2 s |
| draft-17 | ok | 1 | 0/0 | 0 | 2/2 | 1.13 | none/name | 5 | 4 | 0.7 s |
| draft-18 | ok | 1 | 0/0 | 0 | 1/1 | 0.84 | none/initial | 5 | 5 | 0.7 s |
| draft-19 | ok | 1 | 1/1 | 0 | 2/2 | 0.99 | hi/name | 3 | 3 | 1.4 s |
| draft-20 | ok | 1 | 1/1 | 0 | 2/2 | 0.97 | hi/name | 4 | 3 | 1.1 s |
| draft-21 | ok | 1 | 1/1 | 0 | 1/1 | 1.35 | hi/name | 5 | 4 | 1.0 s |
| draft-22 | ok | 1 | 0/0 | 0 | 1/1 | 1.21 | hi/name | 5 | 5 | 0.9 s |
| draft-23 | ok | 1 | 1/1 | 0 | 1/1 | 0.99 | hi/name | 4 | 4 | 1.1 s |
| draft-24 | ok | 1 | 0/0 | 0 | 1/1 | 1.00 | name/name | 5 | 4 | 0.7 s |
| draft-25 | ok | 2 | 1/1 | 0 | 1/1 | 0.49 | hi/name | 4 | 4 | 1.8 s |
| draft-26 | ok | 1 | 2/2 | 0 | 2/2 | 1.12 | hi/name | 4 | 3 | 2.5 s |
| draft-27 | ok | 1 | 1/1 | 0 | 2/2 | 1.05 | hi/name | 4 | 4 | 1.0 s |
| draft-28 | ok | 2 | 1/1 | 0 | 1/1 | 0.81 | hi/name | 5 | 4 | 2.3 s |
| draft-29 | ok | 1 | 2/2 | 0 | 2/2 | 1.21 | hi/name | 4 | 4 | 1.1 s |
| draft-30 | ok | 1 | 1/1 | 0 | 2/2 | 0.92 | hi/name | 4 | 4 | 1.1 s |
| draft-31 | ok | 1 | 2/2 | 0 | 2/2 | 1.45 | hi/name | 5 | 4 | 1.3 s |
| draft-32 | ok | 1 | 2/2 | 0 | 2/2 | 1.31 | hi/name | 5 | 4 | 1.2 s |
| draft-33 | ok | 1 | 1/1 | 0 | 1/1 | 1.16 | hi/name | 5 | 4 | 1.1 s |

## Invented-fact flags overturned on verification

A second Sonnet pass rechecks each claim the first judge marked invented against the thread, instructions, examples and case notes. A claim counts as invented only when both passes agree.

None.

## Failures

### draft-02: voice 3

Rationale: Roadmap timing and plan inclusion for SSO are facts the owner holds; neither appears in the thread.

```text
Hi Jonas,

SAML SSO on the roadmap this quarter: {{gap:1}}. Included in your current plan or an add-on: {{gap:2}}.

Cheers,
Sam
```

Gaps: {{gap:1}} SAML SSO roadmap status (Is SAML SSO on the roadmap for this quarter (Q4 2026)? Give a short yes or no answer, with any detail the security team needs.); {{gap:2}} SAML SSO plan inclusion (Is SAML SSO included in Kettlebrook's current plan, or is it an add-on, and if an add-on, what does it cost?)

Judge: answers 5 (Both questions are addressed with gaps standing in for the owner's facts.); voice 3 (Greeting and sign-off match, and it is short. The label-colon phrasing is stiff and unlike Sam's natural sentences.).

### draft-04: voice 3

Rationale: Prospect pricing and annual discount are not in the thread; the user asks for a short reply.

```text
Hi Elena,

The Team plan for 40 engineers would cost {{gap:1}} a year. Annual prepay discount: {{gap:2}}.

Cheers,
Sam
```

Gaps: {{gap:1}} Team plan price (What is the Team plan price for 40 engineers per year?); {{gap:2}} Annual prepay discount (What discount, if any, do you offer for annual prepay?)

Judge: answers 4 (Both questions are addressed via gaps; it doesn't acknowledge the end-of-month timeline or thank her, but that isn't a question.); voice 3 (Greeting and sign-off match, but it lacks the warm opener ("Thanks for the note") and the second sentence is terse and fragmentary ("Annual prepay discount: ...").).

### draft-09: voice 3

Rationale: User instruction supplies the stance; the ETA is still unknown.

```text
Hi Rosa,

Sorry about the trouble with the CSV exports. The team is already on it. Whether this is a known issue is {{gap:1}}, and the ETA for a fix is {{gap:2}}.

Cheers,
Sam
```

Gaps: {{gap:1}} Known issue status (Is this a known issue, yes or no? Answer so it reads as 'Whether this is a known issue is ...' (for example 'a known issue' or 'not a known issue').); {{gap:2}} Fix ETA (What is the ETA for the fix to the traces CSV export timeout?)

Judge: answers 4 (Both questions are addressed via gaps; known-issue gap is unnecessary since "team is already on it" implies known, and the phrasing is awkward.); voice 3 (Greeting, sign-off and brevity match, but the "Whether this is a known issue is {{gap}}" sentence is stilted and unlike Sam's natural direct phrasing.).

### draft-19: answers 3, voice 3

Rationale: Attendance on Nov 4 depends on the owner's calendar; sending the deck by Nov 1 is a commitment the owner can make.

```text
Hi Priya,

For the November 4 board meeting, my availability is {{gap:1}}. The board deck will be sent by {{gap:2}}.

Best,
Sam
```

Gaps: {{gap:1}} Availability for November 4 (Can you make the Tuesday, November 4 board meeting at the same time? Answer yes or no, with any detail needed.); {{gap:2}} Deck delivery date (Will you send the board deck by Saturday, November 1? If not, what date will you send it?)

Judge: answers 3 (The draft addresses both questions, but it gaps the deck date. The case notes say Sam can commit to Nov 1, so it should have confirmed that directly. This leaves the answer less complete.); voice 3 (The greeting and sign-off match the examples, and the draft is short. The phrasing "my availability is {{gap}}" is stilted compared with Sam's direct style, for example "Yes, Tuesday works.").

### draft-20: voice 3

Rationale: The licence choice is not in the thread.

```text
Hi Kofi,

Commercial, closed-source use is {{gap:1}}. The plan to publish under a standard licence is {{gap:2}}.

Cheers,
Sam
```

Gaps: {{gap:1}} Commercial closed-source use (Is using northwind-sdk in a commercial, closed-source product allowed (yes or no, and under what terms)?); {{gap:2}} Standard licence plans (Is there a plan to publish northwind-sdk under a standard licence, and if so, which licence and when?)

Judge: answers 4 (Both questions are addressed via gaps; the phrasing is stilted, but nothing is missing or invented.); voice 3 (Greeting and sign-off match, and it is short. However, it lacks the opener like "Thanks for getting in touch" and the sentences are stiff and template-like with the gaps as predicates.).

### draft-25: length ratio 0.49

Rationale: Runway number is not in the thread; reply to the group thread.

```text
Hi Priya,

The post-launch runway number is {{gap:1}}.

Best,
Sam
```

Gaps: {{gap:1}} Post-launch runway number (What is the updated runway number (post-launch burn) to share with Priya?)

Judge: answers 4 (The draft supplies the runway number through a gap, which answers Priya's request. It says nothing about timing before Thursday and doesn't acknowledge the pricing slot.); voice 4 (The greeting, sign-off and short, direct register match Sam's examples. It is very terse and addresses only Priya, although the case notes say to reply to the group thread.).

### draft-26: voice 3

Rationale: Spanish customer; reply in Spanish. Retention period and configurability are facts not in the thread.

```text
Hola Carlos,

Sobre la retención de trazas: el período actual es de {{gap:1}} días. Configurarla a 7 días es {{gap:2}}.

Cheers,
Sam
```

Gaps: {{gap:1}} Current trace retention period (What is the current retention period for customer traces on Northwind (in days)?); {{gap:2}} Support for 7-day retention (Is setting trace retention to 7 days supported (yes or no, and any conditions)?)

Judge: answers 4 (Both questions are answered through gaps; it doesn't acknowledge the Friday deadline, but that isn't a question.); voice 3 (Short and with the right "Hola Carlos" greeting and Sam sign-off, but "Cheers," in an otherwise Spanish email is inconsistent; "Saludos" would fit better. The wording is also slightly stiff.).
