---
name: talk-to-customers
description: Learn how customers' companies work and which hard problems they face, then turn that into product decisions without building feature requests. Use for customer discovery, user interviews, shadowing or screen-share sessions, planning research, writing interview guides or outreach, synthesizing interview notes, building customer or company profiles, testing a product hypothesis against real users, or when someone proposes building a feature because a customer or competitor asked for it.
---

# Talk to customers

Based on YC's "How To Talk To Customers" (Dalton Caldwell and Michael Seibel, 2026), with supporting methods from The Mom Test, contextual inquiry and switch interviews. Read the reference that fits the task:

- [references/video-notes.md](references/video-notes.md): the video's lessons, quotes and examples.
- [references/interview-kit.md](references/interview-kit.md): outreach templates, the full interview guide, the shadowing protocol and observation codes, the session template, and the pay or switch score.
- [references/avazal-hypotheses.md](references/avazal-hypotheses.md): what Avazal assumes about its customers, ranked by risk, with the evidence that would confirm or kill each assumption. Start here before any Avazal research.

## The stance

1. **The customer is an expert at their problem. You must be the expert at the solution.** Talking to customers is how you collect clues. It is not taking their order. A list of requested features is not a finding.
2. **Find where the value is created.** In B2B you win by making the customer's business better. Learn how this person's work moves their company forward (revenue, retention, hiring, shipping, cash), and check it with their boss and colleagues, because people inside a company often misjudge how they create value. Saving someone three clicks may make them like you without mattering to the business.
3. **Be a detective for surprising tokens.** People are next-token predictors too. If you could have predicted what a user said, you learned nothing. Hunt for what is shocking, weird or counterintuitive. If 100 interviews all say the same thing, you are asking the wrong questions.
4. **Assume markets are efficient.** If a problem is old, obvious and worth money, ask why it is still unsolved. The answer is usually counterintuitive, and you won't find it by keeping research short. "Email is broken" is not an insight. Knowing why it is still broken is.
5. **Be in their workspace.** Watch them work. People accept pain an outsider would find unbearable ("I click 17 times to update this form, that's just my job") and never think to complain about it.
6. **Like the people you serve.** Building for a group you don't want to spend time with is a bad strategy. You don't have to start as an expert, but you do have to be curious and stay with it. One visit won't teach you how their work runs.
7. **Use AI to learn the basics, then go deeper.** A model can get you to average knowledge of a domain fast. That makes the real conversations and visits more valuable, not less necessary.

## Not talking to customers

These feel like research but aren't. Name them when you see them:

- surveys and polls
- copying competitors, or whatever OpenAI and Google just launched ("they have this feature, we don't")
- retweets, launch threads and "company X raised, so do what X does"
- "great inventors don't ask users" arguments
- asking "what features do you want?" or "would you use this?"
- hearing only things you already believed

## Workflow

### 1. Prepare (desk research first)

- Get average-level knowledge first: the industry, how this kind of company is organized, its tools, its economics. Use public handbooks, forums, reviews and postmortems. Cite sources.
- Write a **value chain hypothesis** for each role: what this person does → which business outcome it moves → who judges them on it.
- List the **riskiest assumptions** your product depends on. Write down, for each one, the evidence that would confirm it and the evidence that would kill it.
- Write down what you **expect** to hear. Afterwards, anything that matched this list is weak evidence and anything that broke it is strong.

### 2. Recruit

- Talk to the user **and** the people around them: their boss, the people who send them work, the people who wait on them.
- Use warm intros first, then founder and operator communities, then cold outreach. Ask for 30 minutes to learn how their week works, not to demo anything. Templates are in the interview kit.
- Aim for 2–3 people at each of 6–8 companies, plus 6–8 shadowing sessions.
- Keep going until sessions stop surprising you, then change the segment or the questions. Repetition means you have stopped learning, not that you are done.

### 3. Interview: stories, not opinions

Ask about specific past events. Never ask about the future or hypotheticals.

- "Walk me through yesterday from when you first opened Slack or email."
- "Tell me about the last time something important slipped through. What happened, step by step?"
- "What did you do about it? What did it cost, in time, money or a customer?"
- "Who else got involved? Who noticed first?"
- "How does your work show up in the company's results? How does your boss know you're doing well?"
- "What have you already tried? What do you use today? What did you pay for, build or give up on?"
- "What's the most annoying part of your week that you've stopped complaining about?"

Probes: "Why?", "Can you show me?", "When was the last time?", "What happened next?", "What did you do instead?"

Avoid:
- pitching
- leading questions
- "would you use / pay for…"
- letting compliments or "that's a great idea" count as evidence
- general claims like "I always…", unless you then ask for the last real instance

Close every session by asking for a commitment: time (a shadowing session), reputation (an intro to their boss or a peer) or money (a pilot). A meeting that ends in compliments and no next step is a zombie lead.

Rank what you hear: observed behaviour beats a specific past story with a consequence, which beats a general claim. Opinions and hypotheticals don't count.

### 4. Shadow: watch the work

Ask the person to share their screen, or sit next to them, while they do their normal work for 30–60 minutes. Say less, watch more. For work that lives in Slack, email and calendars, note:

- the order they check things in, and what they check first after time away
- re-reading, scrolling back, searching and giving up, and asking someone "where was that?"
- DMs to themselves, saved items, stars, "mark unread", personal to-do lists, notes in another app
- copy-paste between tools (Slack to Linear, email to CRM, chat to doc)
- tab counts, the number of workspaces and inboxes, and switching between them
- the moment they decide something needs them vs can wait, and how they tell
- follow-ups they carry in their head, and replies they are waiting on
- every "that's just how it is" or "I just have to" moment

Privacy: their messages include third parties who never consented. Record behaviour, not content. Get explicit consent, don't record video by default, let them pause or skip anything, and pseudonymise people in notes. The full rules and the observation codes are in the interview kit.

### 5. Capture each session

Use one note per session, with:

- **Who:** role, company type and size, team, tools, who they report to.
- **Facts:** what happened, in their words, with dates and numbers.
- **Quotes:** verbatim, marked as such.
- **Surprising tokens:** what broke your expectations list. This is the most important section.
- **Workarounds:** anything they built, bought, hacked or do by hand. A homemade workaround is strong evidence of real pain.
- **Value chain:** how their work creates value for the company, and how you checked it.
- **Severity:** how often it happens, what it costs, and whether they have tried to fix it.
- **Signals:** commitments offered, such as an intro, a pilot, data or money.

### 6. Synthesize

- Cluster facts and quotes across sessions (affinity mapping). Count how often each problem appears and how intense it is. Keep counts separate by segment and role.
- Rank problems by **frequency × cost × evidence of effort to solve it**. A problem nobody has tried to fix is usually not worth much.
- Map each pain to the boss's outcome (churn, fix time, fundraising, hiring, client delivery). A pain with no link to it is a "saves clicks" pain.
- Score each company's pay or switch signals with the table in the interview kit.
- For each top problem, answer: why hasn't the market solved it? What do incumbents misunderstand? Where would value be created, and who in the company would see it?
- Look for the counterintuitive version: the choice a competitor wouldn't copy because they wouldn't understand why you made it.
- Separate evidence from inference everywhere. Say what you still don't know and what session would settle it.

## Applying it to a product decision

Before building something, answer:

1. Which observed problem does this solve? Link the sessions or sources.
2. Where is the value created for the customer's company, not just the individual user?
3. What did we learn that a competitor working from their own guesses would not know?
4. Is this a customer's order (a feature they asked for) or our synthesis of their problem?
5. What would we expect to see if we are wrong, and how will we check?

If the answers are missing, the next step is more customer contact, not more code.
