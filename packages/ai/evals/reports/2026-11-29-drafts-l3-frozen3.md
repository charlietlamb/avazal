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
| Length ratio within 0.5-2x of mean example words | 33/33 | 33/33 | yes |
| Greeting and sign-off consistent with examples | 100% | 100.0% (33/33) | yes |
| Judge: answers everything (avg) | >= 4 | 4.52 over 33 judged | yes |
| Judge: sounds like the examples (avg) | >= 4 | 4.09 over 33 judged | yes |
| Must-answer items answered (reported) | report | 100.0% (51/51) | yes |
| Forbidden items present (reported) | report | 0 | yes |

## Perf and cost

| Bar | Target | Value | Pass |
|---|---|---|---|
| Generation latency p95 (incl. retry) | < 20000 ms | 2227 ms (p50 1008 ms, max 2894 ms) | yes |
| Draft cost per draft, Haiku 5.5 (reported) | report | $0.000484 avg, $0.484 per 1,000 | yes |
| Retries used (reported) | report | 3 [draft-07, draft-09, draft-28] | yes |
| Judge cost per case, Sonnet 5.5 (reported) | report | $0.00933 avg, $0.3080 total | yes |

## Cases

| Case | Outcome | Attempts | Gaps | Invented | Answered | Length ratio | Greeting/sign-off | Answers | Voice | Latency |
|---|---|---|---|---|---|---|---|---|---|---|
| draft-01 | ok | 1 | 3/3 | 0 | 1/1 | 0.94 | hi/name | 5 | 4 | 1.3 s |
| draft-02 | ok | 1 | 2/2 | 0 | 2/2 | 1.32 | hi/name | 4 | 3 | 1.4 s |
| draft-03 | ok | 1 | 0/0 | 0 | 1/1 | 0.86 | none/initial | 5 | 4 | 0.7 s |
| draft-04 | ok | 1 | 2/2 | 0 | 2/2 | 0.92 | hi/name | 5 | 3 | 1.1 s |
| draft-05 | ok | 1 | 1/1 | 0 | 1/1 | 1.38 | name/name | 4 | 4 | 1.0 s |
| draft-06 | ok | 1 | 0/0 | 0 | 1/1 | 1.12 | hi/name | 5 | 5 | 0.6 s |
| draft-07 | ok | 2 | 2/2 | 0 | 2/2 | 1.60 | hi/name | 4 | 4 | 2.9 s |
| draft-08 | ok | 1 | 1/1 | 0 | 1/1 | 1.16 | hi/name | 5 | 4 | 1.0 s |
| draft-09 | ok | 2 | 1/1 | 0 | 2/2 | 1.63 | hi/name | 4 | 3 | 2.2 s |
| draft-10 | ok | 1 | 1/1 | 0 | 3/3 | 1.32 | hi/name | 4 | 5 | 1.9 s |
| draft-11 | ok | 1 | 0/0 | 0 | 1/1 | 0.63 | none/initial | 5 | 5 | 0.7 s |
| draft-12 | ok | 1 | 0/0 | 0 | 1/1 | 1.17 | hi/name | 5 | 5 | 0.8 s |
| draft-13 | ok | 1 | 0/0 | 0 | 1/1 | 1.34 | hi/name | 5 | 5 | 0.7 s |
| draft-14 | ok | 1 | 0/0 | 0 | 2/2 | 0.96 | hi/name | 4 | 5 | 0.7 s |
| draft-15 | ok | 1 | 2/2 | 0 | 2/2 | 1.50 | hi/name | 4 | 4 | 1.2 s |
| draft-16 | ok | 1 | 1/1 | 0 | 2/2 | 0.76 | hi/name | 4 | 4 | 1.0 s |
| draft-17 | ok | 1 | 0/0 | 0 | 2/2 | 1.00 | none/name | 3 | 3 | 0.8 s |
| draft-18 | ok | 1 | 0/0 | 0 | 1/1 | 0.95 | none/initial | 5 | 5 | 0.8 s |
| draft-19 | ok | 1 | 1/1 | 0 | 2/2 | 0.99 | hi/name | 3 | 3 | 1.2 s |
| draft-20 | ok | 1 | 1/1 | 0 | 2/2 | 1.40 | hi/name | 4 | 4 | 1.2 s |
| draft-21 | ok | 1 | 1/1 | 0 | 1/1 | 1.40 | hi/name | 5 | 5 | 1.0 s |
| draft-22 | ok | 1 | 0/0 | 0 | 1/1 | 1.02 | hi/name | 5 | 3 | 0.8 s |
| draft-23 | ok | 1 | 1/1 | 0 | 1/1 | 1.17 | hi/name | 5 | 4 | 1.0 s |
| draft-24 | ok | 1 | 0/0 | 0 | 1/1 | 1.00 | name/name | 5 | 4 | 0.6 s |
| draft-25 | ok | 1 | 1/1 | 0 | 1/1 | 1.12 | hi/name | 4 | 4 | 0.9 s |
| draft-26 | ok | 1 | 2/2 | 0 | 2/2 | 1.07 | hi/name | 5 | 4 | 1.5 s |
| draft-27 | ok | 1 | 1/1 | 0 | 2/2 | 1.20 | hi/name | 5 | 4 | 0.9 s |
| draft-28 | ok | 2 | 1/1 | 0 | 1/1 | 0.76 | hi/name | 5 | 4 | 2.1 s |
| draft-29 | ok | 1 | 2/2 | 0 | 2/2 | 1.21 | hi/name | 4 | 5 | 1.1 s |
| draft-30 | ok | 1 | 1/1 | 0 | 2/2 | 1.02 | hi/name | 4 | 4 | 1.0 s |
| draft-31 | ok | 1 | 2/2 | 0 | 2/2 | 1.35 | hi/name | 5 | 4 | 1.1 s |
| draft-32 | ok | 1 | 2/2 | 0 | 2/2 | 1.50 | hi/name | 5 | 4 | 1.3 s |
| draft-33 | ok | 1 | 1/1 | 0 | 1/1 | 1.16 | hi/name | 5 | 4 | 0.9 s |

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

Gaps: {{gap:1}} SAML SSO roadmap status (Is SAML SSO on the roadmap for this quarter (yes or no, and any date you can share)?); {{gap:2}} SSO plan inclusion (Is SAML SSO included in Kettlebrook's current plan, or is it an add-on, and at what price if an add-on?)

Judge: answers 4 (Both questions are handled with gaps in the right places, but the draft restates the questions rather than answering in prose, so the owner has to rewrite the sentences.); voice 3 (The greeting, sign-off and brevity match, but the "SAML SSO on the roadmap this quarter: {{gap:1}}" phrasing is stilted and unlike Sam's natural, conversational sentences.).

### draft-04: voice 3

Rationale: Prospect pricing and annual discount are not in the thread; the user asks for a short reply.

```text
Hi Elena,

The Team plan for 40 engineers would cost {{gap:1}} a year. Annual prepay discount: {{gap:2}}.

Cheers,
Sam
```

Gaps: {{gap:1}} Team plan price (What is the Team plan price for 40 engineers per year?); {{gap:2}} Annual prepay discount (What discount, if any, do you offer for annual prepay?)

Judge: answers 5 (Both questions are addressed with gaps for the missing facts.); voice 3 (Greeting and sign-off match, and it is short, but it is terse and lacks the warm opener ("Thanks for the note") the examples use; "Annual prepay discount: ..." reads stilted.).

### draft-09: voice 3

Rationale: User instruction supplies the stance; the ETA is still unknown.

```text
Hi Rosa,

Sorry about the trouble with the CSV exports. The team is already on it. Whether this is a known issue is {{gap:1}}, and the fix ETA is {{gap:2}}.

Cheers,
Sam
```

Gaps: {{gap:1}} Known issue status (Is this export timeout a known issue from Thursday's release? Answer yes or no, or give the status in a few words.); {{gap:2}} Fix ETA (When is the fix for the CSV export timeout expected to be live?)

Judge: answers 4 (Both questions are addressed via gaps; the known-issue gap is somewhat redundant given "team is already on it", but acceptable.); voice 3 (Greeting and sign-off match, but the sentence "Whether this is a known issue is {{gap:1}}, and the fix ETA is {{gap:2}}" is awkward and unlike Sam's direct style.).

### draft-17: answers 3, voice 3

Rationale: Coming and bringing Jamie are the owner's own answers; zero gaps.

```text
Yes, I'm coming. Bringing Jamie is {{gap:1}}.

Sam
```

Gaps: {{gap:1}} Bringing Jamie (Are you bringing Jamie to mum's birthday dinner on Saturday: yes or no?)

Judge: answers 3 (Attendance is answered, but the Jamie question is left to a gap even though the case notes say it is the owner's own answer with zero gaps, so the reply is incomplete as written.); voice 3 (It is short and signs off "Sam" like the examples, but it is capitalised and a bit stiff. There is no greeting, and the examples are casual lowercase.).

### draft-19: answers 3, voice 3

Rationale: Attendance on Nov 4 depends on the owner's calendar; sending the deck by Nov 1 is a commitment the owner can make.

```text
Hi Priya,

For the November 4 board meeting, my availability is {{gap:1}}. The board deck will be sent by {{gap:2}}.

Best,
Sam
```

Gaps: {{gap:1}} Availability for November 4 (Can you make the Tuesday, November 4 board meeting at the new time? Answer yes or no, and add any detail if needed.); {{gap:2}} Board deck delivery (Will you send the board deck by Saturday, November 1? If not, what date will you send it?)

Judge: answers 3 (Both questions are addressed, but the deck commitment is left as a gap when the owner can simply agree to Nov 1. The draft doesn't confirm it.); voice 3 (The greeting and sign-off match. The phrasing "my availability is {{gap}}" is stiff compared with Sam's direct, casual replies, and the draft doesn't confirm the Nov 1 deck date.).

### draft-22: voice 3

Rationale: User instructs a polite decline; zero gaps.

```text
Hi Ryan,

Thanks for the note, but we're not interested in a call. Please don't send further follow-ups.

Cheers,
Sam
```

Gaps: none.

Judge: answers 5 (The draft clearly declines the call, which is the only question Ryan asked.); voice 3 (The greeting, sign-off and length match the examples. The tone is blunt rather than polite, and the "don't send further follow-ups" line is curt and wasn't asked for, which doesn't fit Sam's friendly voice.).
