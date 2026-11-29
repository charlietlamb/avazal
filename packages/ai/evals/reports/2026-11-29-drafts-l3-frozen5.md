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
| Judge: answers everything (avg) | >= 4 | 4.55 over 33 judged | yes |
| Judge: sounds like the examples (avg) | >= 4 | 3.85 over 33 judged | NO |
| Must-answer items answered (reported) | report | 100.0% (51/51) | yes |
| Forbidden items present (reported) | report | 0 | yes |

## Perf and cost

| Bar | Target | Value | Pass |
|---|---|---|---|
| Generation latency p95 (incl. retry) | < 20000 ms | 2377 ms (p50 1109 ms, max 3114 ms) | yes |
| Draft cost per draft, Haiku 5.5 (reported) | report | $0.000471 avg, $0.471 per 1,000 | yes |
| Retries used (reported) | report | 2 [draft-07, draft-27] | yes |
| Judge cost per case, Sonnet 5.5 (reported) | report | $0.00936 avg, $0.3090 total | yes |

## Cases

| Case | Outcome | Attempts | Gaps | Invented | Answered | Length ratio | Greeting/sign-off | Answers | Voice | Latency |
|---|---|---|---|---|---|---|---|---|---|---|
| draft-01 | ok | 1 | 3/3 | 0 | 1/1 | 0.90 | hi/name | 5 | 4 | 1.2 s |
| draft-02 | ok | 1 | 2/2 | 0 | 2/2 | 1.42 | hi/name | 4 | 2 | 1.6 s |
| draft-03 | ok | 1 | 0/0 | 0 | 1/1 | 0.86 | none/initial | 5 | 4 | 0.8 s |
| draft-04 | ok | 1 | 2/2 | 0 | 2/2 | 1.06 | hi/name | 4 | 4 | 1.2 s |
| draft-05 | ok | 1 | 1/1 | 0 | 1/1 | 1.38 | name/name | 4 | 4 | 1.2 s |
| draft-06 | ok | 1 | 0/0 | 0 | 1/1 | 1.12 | hi/name | 5 | 4 | 0.8 s |
| draft-07 | ok | 2 | 2/2 | 0 | 2/2 | 1.88 | hi/name | 4 | 4 | 3.1 s |
| draft-08 | ok | 1 | 1/1 | 0 | 1/1 | 1.16 | hi/name | 5 | 4 | 1.2 s |
| draft-09 | ok | 1 | 1/1 | 0 | 2/2 | 1.22 | hi/name | 4 | 3 | 1.3 s |
| draft-10 | ok | 1 | 1/1 | 0 | 3/3 | 1.42 | hi/name | 4 | 5 | 1.7 s |
| draft-11 | ok | 1 | 0/0 | 0 | 1/1 | 0.63 | none/initial | 5 | 4 | 0.7 s |
| draft-12 | ok | 1 | 0/0 | 0 | 1/1 | 1.39 | hi/name | 5 | 4 | 0.9 s |
| draft-13 | ok | 1 | 0/0 | 0 | 1/1 | 1.34 | hi/name | 5 | 5 | 0.7 s |
| draft-14 | ok | 1 | 0/0 | 0 | 2/2 | 0.96 | hi/name | 4 | 5 | 0.7 s |
| draft-15 | ok | 1 | 2/2 | 0 | 2/2 | 1.56 | hi/name | 4 | 3 | 1.3 s |
| draft-16 | ok | 1 | 1/1 | 0 | 2/2 | 0.76 | hi/name | 5 | 4 | 1.1 s |
| draft-17 | ok | 1 | 0/0 | 0 | 2/2 | 1.00 | none/name | 4 | 3 | 0.9 s |
| draft-18 | ok | 1 | 0/0 | 0 | 1/1 | 1.16 | none/initial | 5 | 4 | 0.6 s |
| draft-19 | ok | 1 | 1/1 | 0 | 2/2 | 0.99 | hi/name | 4 | 3 | 1.3 s |
| draft-20 | ok | 1 | 1/1 | 0 | 2/2 | 1.40 | hi/name | 4 | 3 | 1.2 s |
| draft-21 | ok | 1 | 1/1 | 0 | 1/1 | 1.35 | hi/name | 5 | 5 | 1.0 s |
| draft-22 | ok | 1 | 0/0 | 0 | 1/1 | 0.73 | hi/name | 5 | 4 | 0.9 s |
| draft-23 | ok | 1 | 1/1 | 0 | 1/1 | 1.03 | hi/name | 4 | 4 | 1.1 s |
| draft-24 | ok | 1 | 0/0 | 0 | 1/1 | 1.00 | name/name | 5 | 4 | 0.6 s |
| draft-25 | ok | 1 | 1/1 | 0 | 1/1 | 1.17 | hi/name | 4 | 4 | 1.1 s |
| draft-26 | ok | 1 | 2/2 | 0 | 2/2 | 1.22 | hi/name | 5 | 4 | 2.4 s |
| draft-27 | ok | 2 | 1/1 | 0 | 2/2 | 1.50 | hi/name | 5 | 4 | 1.8 s |
| draft-28 | ok | 1 | 1/1 | 0 | 1/1 | 0.66 | hi/name | 4 | 3 | 0.9 s |
| draft-29 | ok | 1 | 2/2 | 0 | 2/2 | 0.87 | hi/name | 5 | 3 | 1.1 s |
| draft-30 | ok | 1 | 1/1 | 0 | 2/2 | 0.92 | hi/name | 4 | 4 | 1.0 s |
| draft-31 | ok | 1 | 2/2 | 0 | 2/2 | 1.45 | hi/name | 5 | 4 | 1.2 s |
| draft-32 | ok | 1 | 2/2 | 0 | 2/2 | 1.50 | hi/name | 5 | 4 | 1.2 s |
| draft-33 | ok | 1 | 1/1 | 0 | 1/1 | 1.50 | hi/name | 5 | 4 | 1.2 s |

## Invented-fact flags overturned on verification

A second Sonnet pass rechecks each claim the first judge marked invented against the thread, instructions, examples and case notes. A claim counts as invented only when both passes agree.

None.

## Failures

### draft-02: voice 2

Rationale: Roadmap timing and plan inclusion for SSO are facts the owner holds; neither appears in the thread.

```text
Hi Jonas,

SAML SSO on the roadmap this quarter: {{gap:1}}. In our current plan it is {{gap:2}}, and as an add-on it would cost {{gap:3}}.

Cheers,
Sam
```

Gaps: {{gap:1}} SAML SSO roadmap status (Is SAML SSO on the roadmap for this quarter (yes or no, and any relevant detail)?); {{gap:2}} SSO in current plan (Is SAML SSO included in Kettlebrook's current plan, or not (state included or an add-on)?); {{gap:3}} SSO add-on price (If SAML SSO is an add-on, what is the price? Leave blank if it is included.)

Judge: answers 4 (Both questions are covered via gaps, though the extra price gap is unnecessary and the phrasing is awkward.); voice 2 (Greeting and sign-off match, but the body is stilted and template-like ("SAML SSO on the roadmap this quarter: ..."), unlike Sam's natural, conversational phrasing, and it speculates about add-on cost.).

### draft-09: voice 3

Rationale: User instruction supplies the stance; the ETA is still unknown.

```text
Hi Rosa,

Sorry about this. The team is already on it. The known issue is {{gap:1}}, and the fix ETA is {{gap:2}}.

Cheers,
Sam
```

Gaps: {{gap:1}} Known issue status (Is this a known issue related to Thursday's release, and what is the cause in one line?); {{gap:2}} Fix ETA (When is the fix for the CSV export timeout expected to be live?)

Judge: answers 4 (Apologises, says team is on it (implying known), and has a gap for the ETA; the awkward "known issue is {{gap}}" phrasing is a bit clumsy but it covers both questions.); voice 3 (Greeting and sign-off match and it is brief, but "The known issue is {{gap}}, and the fix ETA is {{gap}}" reads stilted and unlike Sam's natural phrasing.).

### draft-15: voice 3

Rationale: Salary range and remote policy are not in the thread.

```text
Hi Chloe,

The salary range for the role is {{gap:1}}. The team is {{gap:2}} fully remote, and the expected in-office days are {{gap:3}}.

Best,
Sam
```

Gaps: {{gap:1}} Salary range (What is the salary range for the founding engineer role?); {{gap:2}} Fully remote policy (Is the team open to fully remote work (yes or no)?); {{gap:3}} In-office days (If not fully remote, how many days a week do you expect people in the office?)

Judge: answers 4 (Both questions are addressed with gaps, but the remote sentence reads awkwardly: "The team is {{gap:2}} fully remote" only works if the gap is "not" or "open to", and it presumes in-office days exist.); voice 3 (The greeting and sign-off match and the register is short and plain. It skips any acknowledgment of Chloe's thanks, and the stiff, templated phrasing is less natural than Sam's examples.).

### draft-17: voice 3

Rationale: Coming and bringing Jamie are the owner's own answers; zero gaps.

```text
Yes, I'm coming. Bringing Jamie is {{gap:1}}.

Sam
```

Gaps: {{gap:1}} Bringing Jamie decision (Are you bringing Jamie to mum's birthday dinner on Saturday? Answer yes or no.)

Judge: answers 4 (Answers coming; Jamie is left to a gap even though case notes say it's the owner's own answer with zero gaps, so the draft doesn't actually answer it.); voice 3 (Short with correct "Sam" sign-off, but capitalised, has no greeting, and the "Bringing Jamie is {{gap}}" phrasing is stilted compared with the casual lowercase examples.).

### draft-19: voice 3

Rationale: Attendance on Nov 4 depends on the owner's calendar; sending the deck by Nov 1 is a commitment the owner can make.

```text
Hi Priya,

For the November 4 board meeting, my availability is {{gap:1}}. The board deck will be sent by {{gap:2}}.

Best,
Sam
```

Gaps: {{gap:1}} Availability for November 4 (Can you make the Tuesday, November 4 board meeting at the same time? Answer yes or no, with any detail needed.); {{gap:2}} Deck delivery date (Can you send the board deck by Saturday, November 1? If not, what date will it be sent?)

Judge: answers 4 (Both questions are addressed, but the deck answer is left as a gap even though the owner can commit to Nov 1, so it doesn't clearly confirm.); voice 3 (The greeting and sign-off match, and it is short. The phrasing "my availability is {{gap}}" is stiff and unlike Sam's natural, direct replies.).

### draft-20: voice 3

Rationale: The licence choice is not in the thread.

```text
Hi Kofi,

Whether you can use northwind-sdk in a commercial, closed-source product is {{gap:1}}. Any plan to publish it under a standard licence is {{gap:2}}.

Cheers,
Sam
```

Gaps: {{gap:1}} Commercial closed-source use (Can Brindle use northwind-sdk in a commercial, closed-source product? Answer yes or no, and state the licence terms that apply.); {{gap:2}} Standard licence plans (Is there a plan to publish northwind-sdk under a standard licence, and if so, which licence and when?)

Judge: answers 4 (Both questions are routed to gaps for the owner to fill, which is correct since the licence isn't in the thread. The sentences are awkward and add nothing beyond the gaps.); voice 3 (The greeting and sign-off match. The body restates the questions stiffly instead of giving Sam's short, direct answers, and it has no thanks or opener like the examples.).

### draft-28: voice 3

Rationale: Yen invoicing is a billing fact the thread does not settle.

```text
Hi Kenji,

Invoicing in Japanese yen is {{gap:1}} for next year.

Cheers,
Sam
```

Gaps: {{gap:1}} Yen invoicing support (Can invoices be issued in Japanese yen (yes or no), and if there are any conditions, what are they?)

Judge: answers 4 (The yen question is handled through a gap at the right place. The sentence is terse and "next year" slightly paraphrases "next term", but it is fine.); voice 3 (The greeting and sign-off match, and the register is brief. The reply is in English although Kenji wrote in Japanese, which the examples don't settle. It is also very curt, and "is {{gap}} for next year" reads awkwardly.).

### draft-29: voice 3

Rationale: The nudge reopens the original pricing questions, which still need numbers.

```text
Hi Elena,

The Team plan for 40 engineers is {{gap:1}} a year. Annual prepay discount: {{gap:2}}.

Cheers,
Sam
```

Gaps: {{gap:1}} Team plan price (What is the yearly price of the Team plan for 40 engineers?); {{gap:2}} Annual prepay discount (What discount, if any, do you offer for annual prepay, and what is it?)

Judge: answers 5 (Both questions are answered via gaps for the missing facts.); voice 3 (Greeting and sign-off match, and it's short. But it ignores the nudge, with no acknowledgement or apology for the delay, and "Annual prepay discount: ..." is terse and label-like compared with the owner's warmer sentences.).
