# Interview kit

Ready-to-use material for the workflow in `SKILL.md`. Sources: Rob Fitzpatrick, *The Mom Test*; Teresa Torres, [story-based interviews](https://www.producttalk.org/2021/06/story-based-customer-interviews/) and [interview snapshots](https://www.producttalk.org/2021/07/interview-snapshot/); Beyer & Holtzblatt, contextual inquiry; Bob Moesta, [JTBD forces](https://jobstobedone.org/the-four-forces/) and [timeline](https://jobstobedone.org/the-timeline/); NN/g on [remote contextual inquiry](https://www.nngroup.com/articles/remote-contextual-inquiry/) and [research privacy](https://www.nngroup.com/articles/privacy-and-security/).

## Evidence ladder

Strongest first: **observed behaviour > a specific past story with a consequence > a general claim ("I usually…") > an opinion or hypothetical (discard).**

Bad data is compliments, fluff (generics, hypotheticals, the future) and ideas. "The world's most deadly fluff is: 'I would definitely buy that.'" (Mom Test)

## Who and how many

- At each company talk to 2–3 people: the user, their boss, and a peer who sends them work or waits on them.
- Roles worth covering at small tech teams: founder/CEO (buyer, judges everyone's value), eng lead or on-call engineer (bugs, incidents, "any news on X?"), support/CS/account manager (shared channels and email), ops/chief of staff/EA (follow-ups, scheduling), and a peer on the other end of the user's messages.
- 15–20 conversations across 6–8 companies plus 6–8 shadowing sessions. Themes in one segment usually saturate within about 12 interviews (Guest, Bunce & Johnson 2006). Stop recruiting a segment after 3 sessions in a row add no new tokens, then keep a weekly cadence.
- Recruit, best first: warm intros (end every session asking for 2, including the boss or a peer), founder communities and investor portfolio Slacks, Slack/Discord communities (a research ask, not a pitch), LinkedIn title search at 11–50 person companies.
- Offer the anonymised synthesis, help with their problem, or a gift card. Not a free product.

## Outreach templates

Test each one: "if I received this email, would I respond?" Short, specific, no pitch, no deck.

**Warm intro request**
> Hey Sam, I'm trying to learn how small teams actually run their day across Slack, email and calendar, especially what happens when something important slips. Would you introduce me to [Name]? 30 minutes, no pitch, I'll share what I learn across teams. Forwardable blurb below.
>
> *Blurb:* [Me] is talking to founders and engineers at 5–50 person teams about how work moves through Slack, email and calendar. 30 min, research only, no sales.

**Cold email or LinkedIn**
> Hi [Name], I'm a founder researching how small software teams like [Company] handle Slack, email and calendar. I'm not selling anything. I'd like to hear the story of the last time something important got missed or arrived late. 30 min this week or next? I'll send you the patterns I find across ~15 teams.

**Community post**
> Researching (not selling): how do 5–50 person teams keep track of what matters across Slack, email and calendar? Looking for founders, eng leads and support folks for a 30-min chat about real recent examples. I'll share an anonymised write-up. DM me.

**Shadowing ask, after a good interview**
> That was really useful. Would you let me watch over screen share for 45 minutes while you do your normal morning Slack and email? You choose what to show, you can pause any time, I note what you do, not what messages say, and I don't record unless you say yes.

**Boss or peer ask, through the interviewee**
> [Name] mentioned you're the person they work with most on [X]. I'd like to hear how that work looks from your side. 20 minutes?

## Interview guide (45 min)

Never mention the product, AI or your ideas until the last 5 minutes, and only if asked. No "would you", "do you ever" or "how often". When they generalise, wait, then: "Can you think of the last time that happened?"

**A. Opening (3 min).** Consent: recording yes or no, quotes anonymised, they can skip anything. "There are no right answers. I'm here to learn how your work actually goes, messy parts included."

**B. Role and value (8 min).**
- User: "What does the company pay you for?" · "Think of a recent week your boss would call great. What happened?" · "What, if you stopped doing it, would someone notice within a day? A month? Who?" · "Whose messages matter most to your work?" · "How does your boss find out you're doing well?"
- Boss, about each person interviewed: "What is [person] for? What would break if they left tomorrow?" · "Tell me about the last time something they owned was dropped or late. What did it cost?" · "Tell me about the last time you didn't know something you needed to." · "Who chose your tools? Tell me about the last tool the team switched to or abandoned."
- Peer: "When you need something from [person], how do you get it? Tell me about the last time it was slow or got lost."

**C. Stories (20 min, pick 2–3), always the most recent real instance.**
- "…the last time you found out about something important later than you should have."
- "…the last time a customer reported a bug. Where did it arrive, and what happened until it was fixed?"
- "…the last time you had to find an earlier thread, email or decision. What did you search for, and where?"
- "…the last time you promised a follow-up. How did you make sure it happened? Did it?"
- "Walk me through yesterday morning, from the moment you first opened Slack or email."
- "…the last 'everything's on fire' moment. How did you first hear about it?"
- "…the last time you prepared for a meeting. What did you dig up, and from where?"

Probes, one at a time: "What happened next?" · "How did you notice?" · "Who else was involved?" · "What did that cost? Who felt it?" · "Can you show me?" · "Have you tried anything to stop it happening again? Why did you stop?" · "You said 'usually'. When was the last time?" · Say your interpretation aloud and let them correct it. · "This has been around a while. Why do you think nothing's fixed it?"

**D. Switch story (8 min).** "Tell me about the last tool you or your team started or stopped using for communication or tasks." Walk the timeline: first thought (push it further back, it's almost always earlier than reported), passive looking, the event that made it urgent, active looking, deciding, first use. Forces: push ("what was going wrong?"), pull ("what did you picture getting?"), anxiety ("what worried you?"), habit ("what almost kept you on the old way?"), and "who had to agree?"

**E. Close (5 min), ask for a commitment.** Time: "Could I watch you work for 45 minutes this week?" Reputation: "Who's the one person I should talk to next?" Only after strong, costly pain: "If we built something for this, would you and two teammates try it for two weeks?" Write down exactly what they agreed to.

| Don't ask | Ask instead |
|---|---|
| "Would you use a tool that labels messages by priority?" | "Tell me about the last time an important message got buried." |
| "Is Slack overload a problem for you?" | "Walk me through yesterday morning in Slack." |
| "What features would you want?" | "What have you tried? Why did you stop?" |
| "How much would you pay?" | "What do you pay for today in this area? Who approved it?" |

## Shadowing protocol (45–60 min)

**Before.** Book their real triage window, not a demo slot. They share the whole desktop with notifications on and work as usual. Test screen sharing the day before. You are an apprentice: don't teach, suggest or demo.

**Consent and privacy.** Their Slack and inbox contain third parties who never consented, so:
1. Record behaviour, not content: "opened DM from Customer A, re-read twice, copied link to Linear".
2. No video by default. Audio only with explicit consent. No screenshots unless the participant takes and redacts them.
3. The participant controls the share and can pause or skip anything. Ask first: "Is there anything I shouldn't see?"
4. Pseudonymise in notes ("CTO", "Customer A"). Quote message text only if they approve the exact words.
5. Offer an NDA, and check company policy on sharing customer data.
6. Delete raw notes and recordings 30 days after synthesis; keep only anonymised snapshots.

**Structure.** 0–5 min consent ("narrate if you like, but mostly just work"). 5–40 min watch and code, asking only at natural pauses: "What were you thinking just then?" 40–55 min retrospective tour of their unread, saved, starred, DMs to self, pinned tabs and real to-do system: "What's the story behind this one?" 55–60 min commitment and intros.

**Observation codes** (tally as you go):

| Code | Watch for |
|---|---|
| SW | Switching between apps or tabs (count) |
| RR | Re-reading a message or thread |
| SELF | DM to self, save for later, star, mark unread, snooze, reminder |
| TAB | Tabs or windows kept open as reminders |
| SRCH | Search: query, app, whether it worked, how long |
| CP | Copy-paste into another tool, and why |
| ASK | Asking someone "where was that?" |
| IGN | Badges or unreads deliberately left alone (ask why) |
| INT | A notification interrupts focus, and what happens next |
| CAL | The calendar drives work, e.g. prepping a meeting by searching |
| PHN | Switching to the phone |
| JUST | "That's just how it is". The gold. |
| WOW | Anything surprising. Write it down immediately. |

## Session capture template

Fill in within 2 hours.

```md
# Session: [company pseudonym] / [role] / [date] / [interview | shadow]
Segment:   Team size:   Tools:
Consent: notes / audio / quotes OK?   Delete by:

## Quick facts
Role, tenure, reports to, who depends on them

## Value chain
- What the company pays them for (their words):
- What their boss says they're for:
- Most important inbound (people, channels):
- Who waits on them:

## Stories (one block each)
Trigger → what happened → how they noticed → who was involved → outcome → cost
Evidence: observed / specific past story / general claim

## Quotes (verbatim, approved)

## Tokens (surprising, couldn't have predicted)

## Workarounds and coping moves
Code, what, why, how long

## Code tally (shadow only)
SW _ RR _ SELF _ TAB _ SRCH _ (worked _) CP _ ASK _ IGN _ INT _ CAL _ PHN _ JUST _

## Switch story
Tool, first thought, event, push, pull, anxiety, habit, who had to agree

## Severity of the main pain (0–4)
0 none · 1 annoyance · 2 regular wasted time · 3 missed commitment or teammate blocked · 4 cost a customer, money or incident time

## Commitment
Time / reputation (intro to ___) / money / none. Next step and date:

## Hypotheses touched: confirms / weakens / kills, and why
```

## Synthesis

1. One snapshot per session (Torres): quick facts, a memorable quote, opportunities, insights, an experience map.
2. Weekly affinity map: one note per observation, grouped bottom-up by the job or problem, never by feature, labelled in the customer's words.
3. Count on a sessions × themes grid: how many people, highest severity, how many observations were behaviour rather than story, by segment and role.
4. Value-chain map per company: connect each pain to the boss's outcome (churn, bug fix time, fundraising, hiring, client delivery). A pain with no link is a "saves clicks" pain.
5. Forces map per switch story. Most switches fail on anxiety and habit, not pull.
6. A running token list, re-ranked weekly. These are the leads.
7. Pay or switch score per company:

| Signal | Score |
|---|---|
| Already tried to fix it (built a workaround, paid for a tool, wrote rules) | +2 |
| Severity 3–4 story in the last 30 days | +2 |
| The boss names the cost unprompted | +2 |
| Agreed to shadowing or a pilot with 3+ teammates | +2 |
| Introduced their boss or a peer | +1 |
| Current spend in this area, with a named approver | +1 |
| Only compliments, "send me a link when it launches" | 0, zombie lead |

8. A hypothesis board: each hypothesis gets a running tally of confirming and killing evidence. Change plans only on behaviour-level evidence.
