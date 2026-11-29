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
| Judge: answers everything (avg) | >= 4 | 4.45 over 33 judged | yes |
| Judge: sounds like the examples (avg) | >= 4 | 4.09 over 33 judged | yes |
| Must-answer items answered (reported) | report | 100.0% (51/51) | yes |
| Forbidden items present (reported) | report | 0 | yes |

## Perf and cost

| Bar | Target | Value | Pass |
|---|---|---|---|
| Generation latency p95 (incl. retry) | < 20000 ms | 2288 ms (p50 1058 ms, max 2879 ms) | yes |
| Draft cost per draft, Haiku 5.5 (reported) | report | $0.000472 avg, $0.472 per 1,000 | yes |
| Retries used (reported) | report | 2 [draft-07, draft-28] | yes |
| Judge cost per case, Sonnet 5.5 (reported) | report | $0.00934 avg, $0.3082 total | yes |

## Cases

| Case | Outcome | Attempts | Gaps | Invented | Answered | Length ratio | Greeting/sign-off | Answers | Voice | Latency |
|---|---|---|---|---|---|---|---|---|---|---|
| draft-01 | ok | 1 | 3/3 | 0 | 1/1 | 0.90 | hi/name | 4 | 5 | 1.3 s |
| draft-02 | ok | 1 | 2/2 | 0 | 2/2 | 1.07 | hi/name | 4 | 3 | 1.5 s |
| draft-03 | ok | 1 | 0/0 | 0 | 1/1 | 0.86 | none/initial | 5 | 5 | 0.7 s |
| draft-04 | ok | 1 | 2/2 | 0 | 2/2 | 1.26 | hi/name | 5 | 4 | 1.2 s |
| draft-05 | ok | 1 | 1/1 | 0 | 1/1 | 1.38 | name/name | 4 | 3 | 1.0 s |
| draft-06 | ok | 1 | 0/0 | 0 | 1/1 | 0.91 | hi/name | 5 | 4 | 0.7 s |
| draft-07 | ok | 2 | 2/2 | 0 | 2/2 | 1.88 | hi/name | 4 | 4 | 2.9 s |
| draft-08 | ok | 1 | 1/1 | 0 | 1/1 | 1.26 | hi/name | 4 | 4 | 1.1 s |
| draft-09 | ok | 1 | 1/1 | 0 | 2/2 | 1.32 | hi/name | 4 | 3 | 1.4 s |
| draft-10 | ok | 1 | 1/1 | 0 | 3/3 | 1.42 | hi/name | 4 | 4 | 1.1 s |
| draft-11 | ok | 1 | 0/0 | 0 | 1/1 | 0.63 | none/initial | 5 | 5 | 0.6 s |
| draft-12 | ok | 1 | 0/0 | 0 | 1/1 | 1.17 | hi/name | 5 | 5 | 0.8 s |
| draft-13 | ok | 1 | 0/0 | 0 | 1/1 | 1.03 | hi/name | 5 | 5 | 0.6 s |
| draft-14 | ok | 1 | 0/0 | 0 | 2/2 | 0.96 | hi/name | 4 | 5 | 0.8 s |
| draft-15 | ok | 1 | 2/2 | 0 | 2/2 | 1.38 | hi/name | 4 | 3 | 1.3 s |
| draft-16 | ok | 1 | 1/1 | 0 | 2/2 | 0.76 | hi/name | 5 | 4 | 1.1 s |
| draft-17 | ok | 1 | 0/0 | 0 | 2/2 | 0.88 | none/name | 3 | 3 | 0.9 s |
| draft-18 | ok | 1 | 0/0 | 0 | 1/1 | 1.16 | none/initial | 5 | 5 | 0.7 s |
| draft-19 | ok | 1 | 1/1 | 0 | 2/2 | 0.99 | hi/name | 3 | 3 | 1.3 s |
| draft-20 | ok | 1 | 1/1 | 0 | 2/2 | 1.26 | hi/name | 4 | 4 | 1.5 s |
| draft-21 | ok | 1 | 1/1 | 0 | 1/1 | 1.40 | hi/name | 5 | 4 | 1.0 s |
| draft-22 | ok | 1 | 0/0 | 0 | 1/1 | 1.16 | hi/name | 5 | 5 | 0.8 s |
| draft-23 | ok | 1 | 1/1 | 0 | 1/1 | 0.99 | hi/name | 4 | 4 | 1.0 s |
| draft-24 | ok | 1 | 0/0 | 0 | 1/1 | 1.00 | name/name | 5 | 4 | 0.6 s |
| draft-25 | ok | 1 | 1/1 | 0 | 1/1 | 0.90 | hi/name | 4 | 4 | 0.9 s |
| draft-26 | ok | 1 | 2/2 | 0 | 2/2 | 1.17 | hi/name | 5 | 4 | 1.8 s |
| draft-27 | ok | 1 | 1/1 | 0 | 2/2 | 1.20 | hi/name | 5 | 5 | 0.9 s |
| draft-28 | ok | 2 | 1/1 | 0 | 1/1 | 1.02 | hi/name | 5 | 3 | 2.3 s |
| draft-29 | ok | 1 | 2/2 | 0 | 2/2 | 1.16 | hi/name | 4 | 5 | 1.1 s |
| draft-30 | ok | 1 | 1/1 | 0 | 2/2 | 0.92 | hi/name | 4 | 4 | 1.1 s |
| draft-31 | ok | 1 | 2/2 | 0 | 2/2 | 1.45 | hi/name | 5 | 4 | 1.2 s |
| draft-32 | ok | 1 | 2/2 | 0 | 2/2 | 1.45 | hi/name | 5 | 4 | 1.1 s |
| draft-33 | ok | 1 | 1/1 | 0 | 1/1 | 1.16 | hi/name | 5 | 4 | 1.0 s |

## Invented-fact flags overturned on verification

A second Sonnet pass rechecks each claim the first judge marked invented against the thread, instructions, examples and case notes. A claim counts as invented only when both passes agree.

None.

## Failures

### draft-02: voice 3

Rationale: Roadmap timing and plan inclusion for SSO are facts the owner holds; neither appears in the thread.

```text
Hi Jonas,

SAML SSO on the roadmap this quarter: {{gap:1}}. It would be included in your current plan: {{gap:2}}.

Cheers,
Sam
```

Gaps: {{gap:1}} Roadmap status this quarter (Is SAML SSO on the roadmap for this quarter? Answer yes or no, with any detail you want the security team to have.); {{gap:2}} Included in current plan (Is SAML SSO included in Kettlebrook's current plan, or is it an add-on? State included or add-on and the add-on price if relevant.)

Judge: answers 4 (Both questions are addressed through gaps, though the phrasing is awkward and the draft doesn't acknowledge the end-of-next-week deadline.); voice 3 (The greeting and sign-off match, and it is short. The body reads like a stilted form ("SAML SSO on the roadmap this quarter: {{gap:1}}") rather than Sam's natural, conversational sentences.).

### draft-05: voice 3

Rationale: Mentor asks for a coffee; the owner's availability is unknown.

```text
Tom! Coffee sounds good. My availability next week is {{gap:1}}.

Sam
```

Gaps: {{gap:1}} Availability Tuesday to Thursday (When are you free for coffee with Tom next week (Tuesday to Thursday, 20 to 22 October)?)

Judge: answers 4 (Agrees to coffee and gaps availability; doesn't address the launch question, but that's not a direct request needing an answer.); voice 3 (Greeting "Tom!" and sign-off match, but the capitalized, more formal "My availability next week is..." phrasing is stiffer than Sam's lowercase, casual style.).

### draft-09: voice 3

Rationale: User instruction supplies the stance; the ETA is still unknown.

```text
Hi Rosa,

Sorry about this. The team is already on it. The known issue is {{gap:1}}, and the ETA for a fix is {{gap:2}}.

Cheers,
Sam
```

Gaps: {{gap:1}} Known issue status (Is this a known issue linked to Thursday's release? Confirm in a few words what the team has found, or say it is not known yet.); {{gap:2}} Fix ETA (When will the CSV export fix be live? Give the date and time (UTC) or say when it is expected.)

Judge: answers 4 (Both questions are addressed with gaps, though the known-issue answer is partly implied by "team is already on it" and then awkwardly left to a gap.); voice 3 (Greeting and sign-off match, and it is short, but "The known issue is {{gap}}, and the ETA for a fix is {{gap}}" reads stiff and mechanical compared with Sam's natural phrasing.).

### draft-15: voice 3

Rationale: Salary range and remote policy are not in the thread.

```text
Hi Chloe,

The salary range is {{gap:1}}. The team is {{gap:2}} fully remote, and the expected in-office days are {{gap:3}}.

Best,
Sam
```

Gaps: {{gap:1}} Salary range (What is the salary range for the founding engineer role?); {{gap:2}} Fully remote policy (Is the team open to fully remote work? Answer yes or no.); {{gap:3}} Office days per week (How many days a week do you expect people in the office, if not fully remote?)

Judge: answers 4 (Both questions are addressed with gaps, though the remote sentence "The team is {{gap:2}} fully remote" reads awkwardly and splits the policy across two gaps.); voice 3 (Greeting and sign-off match and the length is short, but it has no acknowledgement of Chloe's thanks and the phrasing is stiff and clunky.).

### draft-17: answers 3, voice 3

Rationale: Coming and bringing Jamie are the owner's own answers; zero gaps.

```text
Yes, I'm coming. Jamie is {{gap:1}}.

Sam
```

Gaps: {{gap:1}} Jamie attending (Is Jamie coming to mum's birthday dinner on Saturday? Answer yes or no, or give a short note.)

Judge: answers 3 (It confirms attendance, but it leaves the Jamie answer as a gap even though the case notes say that answer is the owner's own decision and should need no gap.); voice 3 (It is short and signs off "Sam" like the examples, but it uses sentence-case capitals and a formal "Yes, I'm coming" where the examples are casual and lowercase, with no greeting and no warmth.).

### draft-19: answers 3, voice 3

Rationale: Attendance on Nov 4 depends on the owner's calendar; sending the deck by Nov 1 is a commitment the owner can make.

```text
Hi Priya,

For the November 4 board meeting, my availability is {{gap:1}}. The board deck will be sent by {{gap:2}}.

Best,
Sam
```

Gaps: {{gap:1}} Availability for November 4 (Can you make the rescheduled Tuesday, November 4 board meeting? Answer yes or no, with any time constraint.); {{gap:2}} Board deck delivery (Will you send the board deck by Saturday, November 1? If not, what date will you send it?)

Judge: answers 3 (Both questions are addressed through gaps, but the deck answer is left open although the owner could simply commit to Nov 1.); voice 3 (Greeting and sign-off match, and it is short, but the phrasing is stiff and gap-filled where Sam's replies are direct ("Yes, Tuesday works").).

### draft-28: voice 3

Rationale: Yen invoicing is a billing fact the thread does not settle.

```text
Hi Kenji,

Thanks for checking. Whether invoices can be issued in Japanese yen from next term is {{gap:1}}.

Cheers,
Sam
```

Gaps: {{gap:1}} Yen invoicing support (Can invoices be issued in Japanese yen from next term? Answer yes or no, with any conditions to state.)

Judge: answers 5 (The only question is answered via a gap placed where the yes/no fact belongs.); voice 3 (The greeting and sign-off match, and it is short and casual. It is written in English to a Japanese-language email, which the examples don't settle. The sentence restating the question is a little stiff.).
