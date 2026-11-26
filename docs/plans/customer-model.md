# Customer model

Status: design only, nothing built. Drafted 2026-11-23 from the customer research swarm (eight desk-research reports on startups, scaleups, agencies, customer-facing teams, first-hand complaints, earlier products and Avazal's own assumptions). Method: the [`talk-to-customers`](../../.agents/skills/talk-to-customers/SKILL.md) skill and YC's "How To Talk To Customers".

This is the data model behind an internal dashboard where we record how customer companies work, the problems they live with, and how sure we are of each one. It is a research database, not a product feature. Over time it becomes the place where every product decision has to point to evidence.

## What it has to answer

1. How does this company make money, and what is each leader judged on?
2. Who does what, who depends on whom, and through which channels?
3. How does the work actually flow, step by step, and where does it break?
4. What does each break cost, measured against what the boss cares about?
5. Which breaks recur across companies, and why hasn't the market fixed them?
6. What did we learn that we didn't expect?
7. Which of Avazal's assumptions does the evidence support, and which does it kill?

A model that can't answer 4 or 6 just stores features people asked for, which the video tells us not to do.

## Principles

- **Only observations count as evidence.** Every claim about a company, problem or pattern cites observations, and every observation carries its strength: *observed* (we watched it), *story* (a specific past event with a consequence), *claim* ("we usually…") or *opinion*. Opinions are kept but have zero weight.
- **Problems sit on the work, not on a person.** A problem is a break at a step or handoff in a flow. It names four parties separately, because research keeps showing they are different people: who **feels** it, who **causes** it, who **notices**, and who would **pay** to fix it. In the "customer left on read" pattern those are the customer, the engineers who fixed it inside a thread, the CSM (days later or never), and the CEO.
- **Value is measured at outcomes.** Every flow moves one or more company outcomes (new revenue, retention, shipping speed, cash, fundraising, hiring, margin). A problem's cost has to trace back to an outcome. A problem with no path to an outcome is flagged as *saves clicks*.
- **Instances and patterns are separate.** "At Company X, customers wait days for fix updates" is an instance. "Customer left on read after an internal fix" is a pattern that links many instances. Counts, scores and rankings live on patterns. Evidence lives on instances.
- **Surprise is recorded when we capture, not afterwards.** Before each session we write predictions. Each observation is marked *expected*, *new* or *contradicts*. The dashboard ranks tokens, not confirmations.
- **Every problem gets a root-cause type:** *tooling*, *norm*, *incentive*, *capacity* or *information*. The research says the most intense problems are norms (the always-on expectation, unclear ownership), and software alone doesn't fix a norm. This field stops us proposing an app for a culture problem.
- **Provenance is never mixed silently.** Each company is *interviewed*, *public* (handbooks, blogs, postmortems), *composite* (a stitched archetype) or *internal* (us). Counts can be filtered by provenance, and field evidence is always shown apart from desk evidence.
- **We store behaviour, not content.** No message bodies. People are pseudonymised by role. Quotes are stored only when the person approved the exact words. This follows the shadowing consent rules in the interview kit and Slack's terms.

## The model

Four layers: **Evidence** (what we saw), **Company** (how it works), **Problems** (where it breaks), and **Bets** (what we think and what we'd build).

```mermaid
erDiagram
  SOURCE ||--o{ OBSERVATION : yields
  SESSION ||--|| SOURCE : is
  SESSION ||--o{ PREDICTION : "written before"
  ORGANIZATION ||--o{ PERSON : employs
  ORGANIZATION ||--o{ OUTCOME : "judged on"
  ORGANIZATION ||--o{ FLOW : runs
  ORGANIZATION ||--o{ ORG_LINK : "customer / client / investor of"
  PERSON ||--o{ ROLE_ASSIGNMENT : holds
  ROLE ||--o{ ROLE_ASSIGNMENT : "filled by"
  ROLE }o--o{ OUTCOME : "creates value for"
  PERSON ||--o{ RELATIONSHIP : "from / to"
  PERSON ||--o{ TIME_ALLOCATION : spends
  DUTY ||--o{ DUTY_SHIFT : "rotates through"
  FLOW ||--o{ STEP : has
  STEP ||--o{ HANDOFF : "to next"
  STEP }o--|| CHANNEL : "happens in"
  CHANNEL }o--|| TOOL : "is part of"
  FLOW }o--o{ OUTCOME : moves
  PROBLEM }o--|| STEP : "breaks at"
  PROBLEM }o--o| HANDOFF : "or breaks at"
  PROBLEM }o--|| PATTERN : "instance of"
  PROBLEM ||--o{ WORKAROUND : "patched by"
  PATTERN ||--o{ EXISTING_SOLUTION : "attempted by"
  OBSERVATION }o--o{ PROBLEM : supports
  OBSERVATION }o--o{ INSIGHT : supports
  OBSERVATION }o--o{ HYPOTHESIS : "confirms / kills"
  PATTERN }o--o{ OPPORTUNITY : "addressed by"
  ORGANIZATION ||--o{ COMMITMENT : gives
```

### Evidence layer

| Entity | Fields | Notes |
|---|---|---|
| **Source** | kind (interview, shadow, public post, handbook, review, study, postmortem, internal data), url, captured_at, captured_by, provenance, credibility (first-hand, vendor, aggregator), consent, delete_by | Vendor content keeps a `vendor` flag so it never outranks first-hand material. |
| **Session** | source, organization, participant, type (interview or shadow), duration, behaviour tallies (the kit's codes: SW, RR, SELF, TAB, SRCH, CP, ASK, IGN, INT, CAL, PHN, JUST, WOW), severity of the main pain (0–4) | Shadow tallies are the only real data on frequency. Desk research can't produce them. |
| **Prediction** | session, statement, outcome (held, broken, untested) | Written before the session. Broken predictions become insights. |
| **Observation** | source, text (paraphrase), quote (approved verbatim, optional), strength (observed, story, claim, opinion), surprise (expected, new, contradicts), about (any mix of organization, person, role, step, handoff, tool, problem), occurred_at | The atomic unit. Everything else cites these. |

### Company layer

| Entity | Fields | Notes |
|---|---|---|
| **Organization** | name or pseudonym, provenance, segment (seed startup, scaleup, agency, consultancy, fractional), headcount, stage, revenue model (seats, usage, retainer, hourly, project), as_of | Also used for the outside parties: customers, clients, investors, vendors, candidates. A company is the hub of its own graph of organizations. |
| **OrgLink** | from, to, kind (customer, client, investor, vendor, partner), value (ARR, retainer, deal size), channels (Slack Connect, guest seat in their workspace, email), response target, who owns the relationship | Who owns the channel matters: in a client-owned workspace the agency is a guest and the client's admin controls apps. Silence on a link is a churn signal, so the link also holds its usual rhythm. |
| **Outcome** | organization, kind (new revenue, retention or NRR, shipping speed, cash collection, fundraise, hiring, margin, compliance), metric, owner (person), current priority | What the boss is judged on. Every problem cost resolves here. |
| **Role** | name (CEO, CTO, EM, PM, CSM, support engineer, AE, AM, PM at an agency, producer, fractional exec), paid_for (self-reported), paid_for (boss-reported) | The two "paid for" fields are stored separately on purpose. The video says people often misjudge how they create value, and a mismatch is a token. |
| **Person** | organization, pseudonym, reports_to, tenure, is_buyer, is_user, uses (tools) | People outside the company (a customer's champion, an investor) are Persons in their own organization. |
| **RoleAssignment** | person, role, share of time | At 10 people the CEO is also the AM for the top accounts and the first salesperson. One person, several roles. |
| **Relationship** | from, to, kind (reports to, sends work to, waits on, escalates to, approves, covers for, sells to, supports, introduces), channels, volume per week, expected response time, direction | This is how members relate to each other. "Waits on" and "sends work to" carry most of the problems. |
| **Duty** and **DutyShift** | duty (support hero, goalie, on-call, CX on-call, fixer), cadence, holder per week, handover method | Research shows interrupts concentrate on whoever holds the rota that week (PostHog Support Hero, Linear's weekly triage, Resend's Fixer), so the job is modelled as well as the person. |
| **TimeAllocation** | person, activity (email, meetings, Slack, building, hiring, selling, status reporting), share, source | Lets the dashboard put "34 hours a week on information processing, strategy 5%" next to the outcomes that person owns. |
| **Flow** | organization, name, outcomes moved, system of record | The heart of the model: how work actually moves. Typical flows: customer issue to resolution, lead to cash, request to delivered, incident, hiring loop, fundraise, client change request to invoice, sales to CS handoff. |
| **Step** | flow, order, action, actor (role or duty), channel, system of record, typical delay | |
| **Handoff** | from step, to step, how it happens (mention, emoji, DM, ticket, meeting, nothing), who is accountable | Most breaks happen here, not inside a step. |
| **Channel** and **Tool** | channel: kind (internal channel, Slack Connect, DM, group DM, shared inbox, personal inbox, calendar, tracker, CRM, phone), owner organization. Tool: product, status (using, tried and dropped, evaluating), who chose it, cost, switch story (push, pull, anxiety, habit, who had to agree) | Tried-and-dropped tools are among the strongest evidence of real pain. |

### Problems layer

| Entity | Fields | Notes |
|---|---|---|
| **Problem** (instance) | organization, statement in their words, step or handoff, feels / causes / notices / pays (people or roles), frequency, cost (outcome, plus time, money, customer, trust), severity 0–4, root-cause type, accepted as normal (the "that's just my job" flag), spoken (complained about) or unspoken (only seen while watching), pattern | `unspoken` is the video's "17 clicks". It only comes from shadowing, and it's the most valuable field. |
| **Workaround** | problem, what, built or bought, who maintains it, how long it has run, abandoned? | Homemade fixes (DMs to self, Claude morning digests, Trello for follow-ups, emoji claim systems) prove the pain is real. |
| **Pattern** | canonical statement, category, root-cause type, linked instances, why unsolved, open questions | Holds the market-efficiency question: "This is old and obvious, so why does it still happen?" |
| **ExistingSolution** | pattern, product (Pylon, Thena, Front, Modem, Slack AI, a DIY Claude digest), what it fixes, what still hurts, price, who buys | Keeps us honest about crowded wedges. |

Pattern categories, taken from what recurred across the eight reports: *ownership*, *closing the loop*, *open loops* (read is not done), *status chasing*, *context fragmentation*, *decision loss*, *handoff loss*, *commercial leakage* (scope, CRM, billing), *silent signals*, *availability norms*, *interrupt concentration*, *duplicate intake*.

### Bets layer

| Entity | Fields | Notes |
|---|---|---|
| **Insight** (token) | statement, what we'd have predicted, what we saw, supporting observations, status (lead, confirmed, dead) | The detective board. Insights come mostly from broken predictions. |
| **Hypothesis** | Avazal's assumption (H1–H8 in [`avazal-hypotheses.md`](../../.agents/skills/talk-to-customers/references/avazal-hypotheses.md)), source doc, confirm criteria, kill criteria, evidence links with stance (supports, weakens, kills) | Plans change only on behaviour-level evidence. |
| **Opportunity** | patterns addressed, outcome moved, who pays, why a competitor wouldn't copy it, what Avazal would *not* do here, linked hypotheses | Every product proposal has to be one of these, with its evidence trail. |
| **Commitment** | organization, kind (time, reputation, money), what was offered, date | Feeds the pay-or-switch score. Compliments are not stored as commitments. |

## Scores the dashboard computes

Each score shows its parts, so nobody has to trust a single number.

- **Instance weight** = severity / 4 × evidence weight of its strongest observation (observed 1.0, story 0.7, claim 0.3, opinion 0) × 1.5 if someone built or paid for a workaround.
- **Pattern score** = sum over companies of each company's strongest instance weight. It is shown with: number of companies, number of segments, share of behaviour-level evidence, field vs desk split, and root-cause mix. A pattern seen at 12 companies only through blog posts must look different from one seen at 3 through shadowing.
- **Pay-or-switch score** per company: the table in the interview kit (already tried to fix it +2, severity 3–4 story in the last 30 days +2, boss names the cost unprompted +2, pilot with 3+ teammates +2, intro to boss or peer +1, current spend with an approver +1).
- **Surprise rate** per segment: the share of observations marked *new* or *contradicts* in recent sessions. When it falls toward zero we have saturated the segment and should change it or change our questions.

## Dashboard views

1. **Company map.** The people graph (reports to, waits on, sends work to), outside organizations around it, and its flows drawn as lanes. Problems appear as marks on steps and handoffs, coloured by severity.
2. **Value chain.** Outcome ← flows ← roles ← people, with problem costs rolled up into each outcome. This is where "saves clicks" problems become visible.
3. **Problem atlas.** Patterns ranked by score, filterable by segment, role, root cause and provenance, each with its "why unsolved" and existing solutions.
4. **Token board.** Insights, newest broken predictions first.
5. **Hypothesis board.** Each Avazal assumption with a running tally of confirming and killing evidence.
6. **Evidence health.** How much is desk vs field, vendor vs first-hand, observed vs claimed, per segment. Today it would read "all desk, no field", which is the honest starting point.

## Worked example: one composite company

Provenance *composite*, built from public writing by Modal, PostHog, Railway, Linear and Resend. Labelled as such everywhere it shows.

- **Organization:** 14 people, seed-stage developer tools, usage-based revenue, about 40 customers in Slack Connect.
- **Outcomes:** new ARR (owner: CEO), retention (CEO, delegated to the first CSM), shipping speed (CTO).
- **People and roles:** CEO (also sales and AM for the top 5 accounts), CTO, 8 engineers, 1 CSM, 1 designer. Duty: weekly support hero.
- **Relationships:** each customer champion *sends work to* whoever is on the support rota; the CSM *waits on* engineers for fixes; the CEO *escalates to* the CTO.
- **Flow "customer issue to resolution":** (1) customer posts in their Slack Connect channel → (2) someone claims it → (3) engineers swarm in an internal thread → (4) Linear issue → (5) PR merged → (6) customer is told.
- **Problem at handoff 5 → 6:** "No one thinks to message the customer." Feels: customer champion. Causes: engineers focused on the fix. Notices: the CSM, days later. Pays: the CEO, through retention. Severity 3. Root cause: *information* (nothing links the merged PR back to the customer's message) plus *norm* (attention goes to the fix). Workaround: manual status in Pylon ("On you"), or nothing. Evidence: Modal's essay (story, public). Pattern: *closing the loop*.
- **Problem at handoff 1 → 2:** nobody is sure who owns a new message; people try mark-unread and DMs ("got this?"). Pattern: *ownership*. Root cause: *norm*; the known fix is a named rotation, which this company has.

Even desk-only, the example already says something useful. The second problem is mostly solved here by a human rota, so software adds little. The first isn't solved, and fixing it is a linking problem, which Avazal already does.

## Problems the research found, ranked

From eight desk reports. Every row is still desk evidence, mostly public first-hand writing (Hacker News, handbooks, postmortems) plus some vendor material. None is confirmed in the field yet.

| # | Pattern | Segments | Where it breaks | Feels / pays | Root cause | Strongest evidence | Why unsolved |
|---|---|---|---|---|---|---|---|
| 1 | **Customer left on read after an internal fix** | Startup, scaleup, CS teams | Fix shipped → customer told | Customer / CEO, head of CS | Information, norm | Modal: engineers "swarm on a support issue for hours… and no one thinks to message the customer"; Pylon moves tickets back to "On you" when the Linear issue closes; Linear does it by hand | The fix lives in GitHub/Linear and the ask lives in Slack or email; tools own one side only |
| 2 | **Read is not done** (open loops) | Everyone, worst for leads and the most responsive people | Message opened → reply owed | The person, then whoever waits on them | Tooling | "I can't count how many messages I have missed on Slack because Slack assumed that I read them"; DMs to self, Save, Remind, mark unread; 2026 homemade Claude morning digests | Crowded with small vendors; Slack's read state is a platform decision |
| 3 | **Unclear ownership in shared channels** ("who's on it") | CS teams, startups past ~20 customer channels, agencies | New external message → claimed | Customer / head of CS, CEO | Norm | "things still slipped through the cracks"; Railway "after 100+ channels, we became overwhelmed"; the working fixes are named rotas (`@the-fixer`, Support Hero) | The fix is social; ticketing tools (Pylon, Thena) work upmarket at $79–139 a seat |
| 4 | **Always-on availability norm** | Everyone, worst for ICs; overload doubles for execs | Any message → expected reply time | The individual / nobody budgets for it | Norm | 13 first-hand quotes, the most intense theme ("PIP you out"); Boomerang's company-wide Do Not Disturb cut DMs 40% and code written rose 34% | People know the personal fix; managers and peers punish it. A tool for one person can't change a team norm |
| 5 | **Status chasing across sources** | Scaleups, agencies, CoS and PMs | Work in progress → people who need to know | PM, EM, AM / exec | Information | Linear's Slack updates "worked. But not well" at 22 people; Happy Cog PMs spend 25% of their time on client email; "human status aggregator" | Each tool reports on its own data; reconciling them is a human job |
| 6 | **Interrupt load concentrates on a few people** | Scaleups, startups (founder), agencies (owner) | Every inbound ask | Rota holder, founder, the 3–5% go-to people / their boss | Capacity, norm | HBR: "20% to 35% of value-added collaborations come from only 3% to 5% of employees"; "Slack is a queue with your name on it" | It's a role, not a product category; it moves to a new person every week |
| 7 | **Commercial leakage hidden in chat** (scope creep, CRM never updated, handoff context lost) | Agencies, founder-led sales, CS | Client message → change order / CRM / handoff brief | AM, AE / owner, CRO | Incentive, information | "Only 1% … bill for all out-of-scope work"; CRM updated "only under duress"; CS starts with "a name, a contract value, and a one-line use case" | Nobody is paid to copy chat into the system of record |
| 8 | **Decisions and context lost in chat** | Scaleups, startups, consultants | Discussion → durable record | New hires, absentees / leads | Norm, tooling | "I know the answer is in Slack somewhere 5 months ago"; Basecamp: decisions made "because they weren't there at the very moment" | Some people say Slack search is fine; teams that write things down (PostHog, GitLab) fixed it with norms |
| 9 | **Silent signals** (account goes quiet, investor goes cold) | CS, founders | Usual rhythm → absence | CSM, CEO / CEO | Information | Branch and PostHog watch for drops in message volume and stale channels as leading churn indicators | A classifier that labels each message can't see a message that never arrives |
| 10 | **Duplicate intake** (the same bug or request from many customers) | Startups, CS teams | Report → first report / issue | Support, product / CTO | Information | "Three support agents… file three Linear issues"; roadmaps set "by whoever spoke to the founder most recently" | Crowded (Modem, Linear Asks); Slack Connect channels are isolated by design |
| 11 | **The CEO's email load** | Startups | Inbox → decisions | CEO / CEO | Capacity | Levels' CEO logged "34 hours per week on information processing… probably 90% of this time is email"; strategy got 5% | It's partly the job; EAs and inbox tools only make it faster |

Four things cut across the table:

- **The best-known fixes take communication away.** Do Not Disturb for the whole company, Shopify's meeting purge, Reify leaving client Slack, PostHog keeping Slack only for big accounts. Adding more signal can make things worse.
- **Most top problems are norms or ownership, not classification.** The fixes that work are a named person, a rota and a response target. Software can support a norm but not create one.
- **The value sits with one to three people per company:** the CEO, the first customer-facing hire, and whoever holds the rota. That cuts against "small teams adopt together", and it matches the history: team tools die when one holdout vetoes them.
- **One hidden important message outweighs months of saved time.** Superhuman's reported $250k lost deal, SaneBox's misfiled mail, HEY users quitting. Anything that mutes or sorts has to show why, and be easy to undo.

## Decisions

- **Seed it with public companies first.** About 15 organizations from the research (PostHog, Linear, Railway, Modal, Resend, Branch, Levels, Happy Cog, Reify and others) can be entered at *public* provenance right away. That gives the dashboard real shape and an honest "no field evidence yet" banner. Interviews then add *interviewed* companies beside them.
- **Storage:** start with typed files in the repo (`docs/research/companies/<slug>.yaml`, validated against a schema in `@avazal/schema`). Research agents can add a company in a PR, every change is reviewable, and the schema can change cheaply while it settles. Move to Postgres tables and an internal `/internal/customers` route once there are around 20 companies or queries get slow. Moving is a loader script, because the files and the tables share one schema.
- **No message content, ever.** This is also why the model never connects to anyone's Slack or Gmail.

## Open questions

- Should outside parties (a customer's champion, a client's admin) get their own flows, or only appear as actors in ours? The draft keeps them as actors.
- How much time history to keep: a snapshot per research round, or full history? Companies change sharply between 20 and 50 people, so the draft versions each organization by `as_of`.
- Who maintains patterns: a person, or an agent that proposes merges for a person to approve? The draft assumes the agent proposes and a person approves.
