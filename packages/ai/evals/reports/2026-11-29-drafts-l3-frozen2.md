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
| Judge: answers everything (avg) | >= 4 | 4.55 over 33 judged | yes |
| Judge: sounds like the examples (avg) | >= 4 | 4.03 over 33 judged | yes |
| Must-answer items answered (reported) | report | 98.0% (50/51) | yes |
| Forbidden items present (reported) | report | 0 | yes |

## Perf and cost

| Bar | Target | Value | Pass |
|---|---|---|---|
| Generation latency p95 (incl. retry) | < 20000 ms | 2846 ms (p50 1096 ms, max 3173 ms) | yes |
| Draft cost per draft, Haiku 5.5 (reported) | report | $0.000484 avg, $0.484 per 1,000 | yes |
| Retries used (reported) | report | 3 [draft-07, draft-25, draft-28] | yes |
| Judge cost per case, Sonnet 5.5 (reported) | report | $0.00961 avg, $0.3170 total | yes |

## Cases

| Case | Outcome | Attempts | Gaps | Invented | Answered | Length ratio | Greeting/sign-off | Answers | Voice | Latency |
|---|---|---|---|---|---|---|---|---|---|---|
| draft-01 | ok | 1 | 3/3 | 0 | 1/1 | 0.90 | hi/name | 5 | 4 | 1.2 s |
| draft-02 | ok | 1 | 2/2 | 0 | 2/2 | 1.22 | hi/name | 4 | 3 | 1.2 s |
| draft-03 | ok | 1 | 0/0 | 0 | 1/1 | 0.86 | none/initial | 5 | 5 | 0.7 s |
| draft-04 | ok | 1 | 2/2 | 0 | 2/2 | 1.06 | hi/name | 4 | 4 | 1.2 s |
| draft-05 | ok | 1 | 1/1 | 0 | 1/1 | 1.50 | name/name | 4 | 3 | 1.0 s |
| draft-06 | ok | 1 | 0/0 | 0 | 1/1 | 1.12 | hi/name | 5 | 5 | 0.8 s |
| draft-07 | ok | 2 | 2/2 | 0 | 2/2 | 1.88 | hi/name | 5 | 4 | 3.2 s |
| draft-08 | ok | 1 | 1/1 | 0 | 1/1 | 1.16 | hi/name | 5 | 4 | 1.1 s |
| draft-09 | ok | 1 | 1/1 | 0 | 2/2 | 1.32 | hi/name | 4 | 3 | 1.4 s |
| draft-10 | ok | 1 | 1/1 | 0 | 3/3 | 1.42 | hi/name | 4 | 5 | 1.9 s |
| draft-11 | ok | 1 | 0/0 | 0 | 1/1 | 1.58 | none/initial | 5 | 5 | 0.7 s |
| draft-12 | ok | 1 | 0/0 | 0 | 1/1 | 1.28 | hi/name | 5 | 4 | 0.8 s |
| draft-13 | ok | 1 | 0/0 | 0 | 1/1 | 1.34 | hi/name | 5 | 5 | 0.7 s |
| draft-14 | ok | 1 | 0/0 | 0 | 2/2 | 0.90 | hi/name | 4 | 5 | 0.7 s |
| draft-15 | ok | 1 | 2/2 | 0 | 2/2 | 1.38 | hi/name | 4 | 4 | 1.2 s |
| draft-16 | ok | 1 | 1/1 | 0 | 2/2 | 0.76 | hi/name | 5 | 4 | 1.1 s |
| draft-17 | ok | 1 | 0/0 | 0 | 2/2 | 1.00 | none/name | 3 | 3 | 1.0 s |
| draft-18 | ok | 1 | 0/0 | 0 | 1/1 | 0.84 | none/initial | 5 | 4 | 0.6 s |
| draft-19 | ok | 1 | 1/1 | 0 | 1/2 | 1.26 | hi/name | 3 | 3 | 1.4 s |
| draft-20 | ok | 1 | 1/1 | 0 | 2/2 | 1.35 | hi/name | 4 | 4 | 1.2 s |
| draft-21 | ok | 1 | 1/1 | 0 | 1/1 | 1.35 | hi/name | 5 | 5 | 1.0 s |
| draft-22 | ok | 1 | 0/0 | 0 | 1/1 | 1.02 | hi/name | 5 | 3 | 0.8 s |
| draft-23 | ok | 1 | 1/1 | 0 | 1/1 | 0.99 | hi/name | 4 | 4 | 1.1 s |
| draft-24 | ok | 1 | 0/0 | 0 | 1/1 | 1.00 | name/name | 5 | 4 | 0.6 s |
| draft-25 | ok | 2 | 1/1 | 0 | 1/1 | 0.49 | hi/name | 4 | 4 | 1.9 s |
| draft-26 | ok | 1 | 2/2 | 0 | 2/2 | 1.17 | hi/name | 5 | 4 | 2.8 s |
| draft-27 | ok | 1 | 1/1 | 0 | 2/2 | 1.35 | hi/name | 5 | 4 | 1.1 s |
| draft-28 | ok | 2 | 1/1 | 0 | 1/1 | 0.81 | hi/name | 5 | 4 | 2.1 s |
| draft-29 | ok | 1 | 2/2 | 0 | 2/2 | 0.97 | hi/name | 4 | 4 | 1.3 s |
| draft-30 | ok | 1 | 1/1 | 0 | 2/2 | 0.76 | hi/name | 5 | 4 | 1.0 s |
| draft-31 | ok | 1 | 2/2 | 0 | 2/2 | 1.45 | hi/name | 5 | 4 | 1.2 s |
| draft-32 | ok | 1 | 2/2 | 0 | 2/2 | 1.50 | hi/name | 5 | 4 | 1.2 s |
| draft-33 | ok | 1 | 1/1 | 0 | 1/1 | 1.21 | hi/name | 5 | 4 | 1.0 s |

## Invented-fact flags overturned on verification

A second Sonnet pass rechecks each claim the first judge marked invented against the thread, instructions, examples and case notes. A claim counts as invented only when both passes agree.

None.

## Failures

### draft-02: voice 3

Rationale: Roadmap timing and plan inclusion for SSO are facts the owner holds; neither appears in the thread.

```text
Hi Jonas,

SAML SSO on the roadmap this quarter: {{gap:1}}. It is included in your current plan or an add-on: {{gap:2}}.

Cheers,
Sam
```

Gaps: {{gap:1}} SAML SSO roadmap status (Is SAML SSO on the roadmap for this quarter, and if so, what is the exact status or date to give Jonas?); {{gap:2}} SAML SSO plan inclusion (Is SAML SSO included in Jonas's current plan, or is it an add-on, and what is the add-on price if so?)

Judge: answers 4 (Both questions are addressed with gaps for the missing facts, though the phrasing is a mechanical restatement of the questions and leaves the answers entirely blank.); voice 3 (Greeting and sign-off match, and it is short. But the body reads like a robotic Q&A template ("SAML SSO on the roadmap this quarter: ...") rather than Sam's natural conversational sentences, and the second sentence is ungrammatical.).

### draft-05: voice 3

Rationale: Mentor asks for a coffee; the owner's availability is unknown.

```text
Tom! Coffee sounds good. My availability Tuesday to Thursday is {{gap:1}}.

Sam
```

Gaps: {{gap:1}} Availability Tuesday to Thursday (When are you free for coffee with Tom next Tuesday to Thursday (22 to 24 October)?)

Judge: answers 4 (Agrees to coffee and leaves availability as a gap; doesn't touch on the launch, but that wasn't a direct question. The gap description also gives wrong dates (22 to 24 October).); voice 3 (Greeting "Tom!" and the "Sam" sign-off match, and it's short. "My availability Tuesday to Thursday is {{gap:1}}" is stiffer than Sam's casual lowercase style.).

### draft-09: voice 3

Rationale: User instruction supplies the stance; the ETA is still unknown.

```text
Hi Rosa,

Sorry about this. The team is already on it. The known issue is {{gap:1}}, and the ETA for a fix is {{gap:2}}.

Cheers,
Sam
```

Gaps: {{gap:1}} Known issue status (Is this a known issue tied to Thursday's release? Confirm the status to tell Rosa (e.g. known issue, cause found).); {{gap:2}} Fix ETA (When is the fix for the CSV export timeout expected? Give the ETA to share with Rosa, ideally before her Monday finance run.)

Judge: answers 4 (Both questions are addressed, with gaps for the ETA and known-issue status; the known-issue question could have been answered directly since the team is on it.); voice 3 (The greeting and sign-off match, and it is short. But "The known issue is {{gap:1}}, and the ETA for a fix is {{gap:2}}" is stiff and awkward compared with Sam's natural phrasing.).

### draft-17: answers 3, voice 3

Rationale: Coming and bringing Jamie are the owner's own answers; zero gaps.

```text
Yes, I'm coming. Bringing Jamie is {{gap:1}}.

Sam
```

Gaps: {{gap:1}} Bringing Jamie (Are you bringing Jamie to mum's birthday dinner on Saturday: yes or no?)

Judge: answers 3 (Answers attendance, but the Jamie answer, which the case notes call the owner's own decision with zero gaps, is left as a gap instead of being answered.); voice 3 (Short and signed "Sam" like the examples, but the capitalised, stiff phrasing "Bringing Jamie is ___" lacks the lowercase casual tone and has no greeting.).

### draft-19: unanswered item, answers 3, voice 3

Rationale: Attendance on Nov 4 depends on the owner's calendar; sending the deck by Nov 1 is a commitment the owner can make.

```text
Hi Priya,

For the board meeting on Tuesday, November 4, my availability is {{gap:1}}. The board deck will be sent by Saturday, November 1, if {{gap:2}}.

Best,
Sam
```

Gaps: {{gap:1}} Availability for November 4 (Can you make the Tuesday, November 4 board meeting? Answer yes or no, and add any detail you want included.); {{gap:2}} Deck delivery status (Is the board deck ready to send by Saturday, November 1? Tell me the status so I can phrase it.)

Judge: answers 3 (Attendance is handled through a gap, but the deck commitment is made conditional on an unneeded gap, so it is not a clear confirmation.); voice 3 (The greeting and sign-off match, but "my availability is {{gap}}" is stiff and the conditional "if {{gap:2}}" is unlike Sam's direct, short replies.).

### draft-22: voice 3

Rationale: User instructs a polite decline; zero gaps.

```text
Hi Ryan,

Thanks for the note, but we're not interested in a call. Please don't send further follow-ups.

Cheers,
Sam
```

Gaps: none.

Judge: answers 5 (The draft clearly declines the call, which is the only question asked.); voice 3 (The greeting, sign-off and length match the examples. The tone is blunter than "polite" and than Sam's warm style. "Please don't send further follow-ups" is a bit curt and adds something not requested.).

### draft-25: length ratio 0.49

Rationale: Runway number is not in the thread; reply to the group thread.

```text
Hi Priya,

The post-launch runway number is {{gap:1}}.

Best,
Sam
```

Gaps: {{gap:1}} Post-launch runway number (What is the updated runway number (post-launch burn) to share with Priya?)

Judge: answers 4 (The draft supplies the runway number through a gap, which answers the only question. It doesn't acknowledge the pricing slot or the "before Thursday" timing, but neither was asked.); voice 4 (The greeting, sign-off, brevity and register match the examples. It is very terse, and the case notes say to reply to the group thread, but the draft addresses only Priya.).
