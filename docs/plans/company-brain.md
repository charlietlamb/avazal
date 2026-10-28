# Company brain

Historical proposal. The current architecture is [Brain v1](brain-v1.md), with execution steps in [the implementation plan](brain-v1-implementation.md). Where these documents differ, use Brain v1.

Draft, 2026-10-24. What we're building on top of the Gmail and Slack mirrors, before any of it gets built.

## The bet

Mail and Slack get mirrored into Postgres. Agents never get top-K chunks pushed at them. They get a small CLI over that data and look things up themselves: search, read, follow links, write notes. On top of the raw messages, agents keep a set of living markdown documents describing what is going on: work owed, incidents, accounts at risk, deals, people, companies. Every document cites the messages it came from, and its time fields are columns the system can run on.

Raw messages are the facts. Documents are the agents' running understanding of them. The CLI is the only way in, for our agents, for bring-your-own agents, and for us when debugging.

Decided 2026-10-24:
- **Team brain from day one.** One brain per company, so visibility rules ship in the first phase.
- **We run the orchestration agent.** The Jev + Opus pipeline that maintains the brain is internal. Users don't create agents in Avazal. They bring their own, which read and act through the CLI, API and MCP.
- **Documents are agent-internal.** There's no Today view or page editor. People see the effects (drafts, nudges, answers), and they correct the brain by telling an agent ("that's done", "Maya owns this").

## What we learned

**Mintlify ChromaFs** ([post](https://www.mintlify.com/blog/how-we-built-a-virtual-filesystem-for-our-assistant))
- They replaced top-K RAG with a fake read-only filesystem: `ls`, `cat`, `grep` and `find` running in just-bash, an in-process bash emulator, and backed by the database they already had.
- `grep` runs in two stages: a DB filter finds candidate pages, then exact matching runs in memory.
- Access control prunes the file tree per user, so files the user can't see don't exist for the agent.
- Boot is about 100ms. Their real sandbox took 46s and cost around $70k a year at their volume.
- The HN critique holds: this is still retrieval, with a better interface. That's fine, because the interface is what matters.
- Neither they nor Vercel nor Anthropic have published accuracy numbers. We need our own evals.

**Vercel** ([80% fewer tools](https://vercel.com/blog/we-removed-80-percent-of-our-agents-tools), [agents with filesystems](https://vercel.com/blog/how-to-build-agents-with-filesystems-and-bash))
- 18 tools became one bash tool over a well-documented semantic layer. Success went from 80% to 100%, about 3.5x faster, with 40% fewer tokens.
- Their caveat: a messy schema just gives you faster bad queries. The quality of the data layout is the work.

**Anthropic Agent SDK** ([post](https://www.anthropic.com/engineering/building-agents-with-the-claude-agent-sdk))
- Start with agentic search. Add semantic search only if speed or query variety demands it.
- The folder layout is part of the prompt.
- Their own example is an email agent grepping past conversations.

**Ando**
- **What it is:** a messenger that replaces Slack, not an overlay. Email only arrives as a forward into a channel. It explicitly rejects the "company brain" framing.
- **Knowledge pipeline:**
  - each channel has a context page plus a daily journal;
  - nightly "dreaming" writes cross-channel wiki pages, where every item is dated and cites its source, and anything without a source is dropped;
  - a dictionary holds team facts;
  - per-person pages.
- **Tasks:**
  - fields: objective, completion criteria, coordinator, participants, requests, evidence;
  - states: Active, Agent working, Waiting on a person, In review, Blocked, Done, Cancelled;
  - created automatically only when a request spans several turns;
  - there is no task screen; tasks are managed in conversation.
- **Agent inbox:** a durable queue per agent. Items are keyed by event and revision and need an explicit ack. Agents are woken by WebSocket, webhook or polling, because MCP can't wake an idle agent.
- **Search:** message search is keyword-based, with semantic search only over files. They found single-message retrieval poor, so they group messages into labelled "conversational units".
- **The gap for us:** email, plus teams that won't leave Slack. Their FAQ tells those teams to stay on Slack.

**OpenClaw and Hermes Agent**
- **Memory is two tiers:**
  - A tiny profile that is always in the prompt, with a hard cap (Hermes: about 2k characters). Going over the cap returns an error, which forces the agent to consolidate.
  - Everything else is reached through search.
- **Hermes rule:** TODOs and progress don't go in memory, because they can be recovered from history.
- **OpenClaw's lesson:** an unbounded `MEMORY.md` bloated and went stale. Their fixes:
  - nightly consolidation with promotion gates;
  - provenance on every chunk, plus forget-by-source;
  - untrusted sources are never promoted.
- **Future state is split into four mechanisms:**
  - clock jobs (`at`, `every`, `cron`, each with a timezone);
  - standing intents: a trigger, a scope, an expiry, a fire budget and a cooldown, matched with full-text search and no model call;
  - condition watchers: a script decides whether to fire before any LLM wakes;
  - vague goals: a markdown note with a review date.
- **Quiet runs are cheap:** a `NO_REPLY` result skips delivery, but a failure always gets reported.
- **Standing orders:** the scheduler decides *when*; a written order grants the *authority*, with approval gates and an escalation path.
- **Email is hostile input:** each message gets an isolated reader run with almost no tools, and planted instructions are tested.
- **Security record:** malicious ClawHub skills and exposed gateways. Don't run a public skill marketplace without signing and scanning.

## Layers

```
L5  Actions       drafts, replies, automations; standing orders say what needs approval
L4  Time          due_at / next_check_at on docs, intents, calendar → the scheduler wakes agents
L3  Interface     `brain` CLI on just-bash: virtual filesystem + read-only SQL views, per-viewer pruning
L2  Documents     situations, people, orgs, projects: markdown body + typed frontmatter, cited
L1  Indexes       Postgres FTS + pg_trgm, entity links, conversation units
L0  Raw           mail_*, slack_*, calendar_*, contacts_* (exists for mail, planned for Slack)
```

### L0 Raw
This layer already exists for mail, calendar and contacts, and is planned for Slack in `slack-v1.md`. It is never edited by agents. Every higher layer points back here by `(source, id)`.

### L1 Indexes
- **Search:** `tsvector` plus `pg_trgm` in Postgres. No vector store for v1.
- **Entities:** resolve every address and Slack user to a person and an org. The contacts tables are the start, extended with `identity_links` so one person's email and Slack identities merge.
- **Conversation units:**
  - a mail thread already is one;
  - for Slack, a thread is a unit;
  - top-level channel chatter is split into units by time gap and topic. Ando found single-message retrieval poor, and grouping fixed it.

### L2 Documents: the answer to "where do todos live"
A todos table is the wrong shape:
- a pitch deck request, an incident and an account about to churn are all the same kind of thing;
- each is an evolving situation with people, a state, history and maybe a deadline;
- a separate typed table per kind would lock us in before we know the kinds.

Pure markdown files are also wrong. The scheduler can't wake anyone on a deadline buried in prose, permissions can't be enforced, and the UI can't list "due this week".

**Markdown is the interface. Postgres is the storage.** Each document is one row: a markdown body, plus typed columns the system runs on. The agent sees it as a file.

```md
---
kind: request            # request | incident | account | deal | project | person | org | note
title: Pitch deck for Northwind Capital
status: open             # open | waiting | blocked | done | dropped
owner: charlie@avazal.com
people: [maya@northwind.vc]
orgs: [northwind]
due: 2026-10-31
next_check: 2026-10-28T09:00
sources: [mail:thread/18f2a…, slack:C0CBU6N0XKK/1729781234.000100]
---
Maya asked for the updated deck before their Monday partner meeting (mail, 23 Oct).
Needs the Q3 numbers from #finance, still missing (Slack, 24 Oct).

## Log
- 24 Oct: asked Jim for Q3 numbers in #finance
```

- **Tables:**
  - `brain_docs`: path, kind, title, body, status, owner, due_at, next_check_at, visibility, version;
  - `brain_doc_revisions`: every edit with its author, human or agent, so nothing is ever lost;
  - `brain_doc_sources`: the citations;
  - `brain_doc_entities`: links to people, orgs and projects.
- **Kinds are config, not schema:** a kind is a template and a skill describing its fields and lifecycle. A new kind, such as "hiring loop", needs no migration.
- **Entity pages:** people, orgs and projects are documents too, the way Ando has per-person pages. They're for agents, not people.
- **Always in the prompt:** a capped org profile and user profile, Hermes-style.

### L3 Interface: the `brain` CLI
- **What it runs on:** just-bash in-process on the server, with `MountableFs` mounts backed by the database. No container, no boot time, read-only except for the `brain` write commands.
- **Pruning per viewer:** the file tree is built only from what this viewer is allowed to see.

```
/mail/<account>/threads/<id>.md        rendered thread, with headers and links
/slack/<workspace>/<channel>/<date>.md conversation units for that day
/people/<slug>.md  /orgs/<slug>.md     entity pages, with a timeline at the bottom
/docs/open/…  /docs/due/…              documents, laid out by state and date
/calendar/<yyyy-mm-dd>.md
/now.md                                today, deadlines due soon, waiting-on, upcoming meetings
```

```
brain search "deck" --from northwind --since 30d --in mail,slack
brain timeline northwind --since 90d
brain sql "select … from v_threads where …"     read-only views, row-level security on the viewer
brain doc new --kind request …   brain doc edit <path>   brain doc close <path>
brain intent new "when Maya replies" --doc <path> --expires 14d
brain draft reply <thread> …                      creates a draft, never sends
```

- **Two ways to query:** the filesystem is for reading and grepping, SQL is for structured questions ("everything from investors with no reply in 5 days"). Vercel's result says curated, documented views beat the raw tables.
- **One surface for everyone:**
  - our agents call it in-process;
  - bring-your-own agents get the same commands over the public API and MCP;
  - humans get it as a terminal CLI.

  The CLI is the open platform from the pivot.

### L4 Time
- **Documents carry `due_at` and `next_check_at`.** The scheduler, on the existing `jobs` package, wakes an agent on the document with its file as context.
- **Intents:**
  - an intent is "when X happens, look at Y": a trigger on an entity or keyword, an expiry, a fire budget and a cooldown;
  - each new message is matched against intents with full-text search, with no model call;
  - an intent links back to its document.
- **`now.md`:** goes into every agent run, so the agent always knows the date and what's coming.
- **Calendar:** events are already there. Meetings with people tied to a document link to it automatically.
- **Quiet results:** a run that finds nothing to do returns `no_change` and costs one call.

### L5 Actions
- **Permissions:** standing orders per org or user say what an agent may do alone (label, file, update documents) and what needs approval (send, post, accept invites).
- **Drafts first:** drafts are the default output, reusing the existing draft pipeline.
- **Corrections:** since documents are agent-internal, a person's correction to any agent is written to the document as a human revision. Human revisions win over later agent rewrites.
- **Visibility:** every action is logged against the document that caused it.

## The pipeline, using the pitch deck

1. **Arrival.** A message lands in L0 through sync.
2. **Gate, Jev.** A cheap classify decides one of: noise; FYI; action or attention; possibly touches an open document. About 80% stop here, and the existing classification work is this step.
3. **Matching.** Intents are checked in SQL. A match wakes the agent on that document.
4. **Understand, Opus.**
   - The agent runs with the CLI and `now.md`.
   - It works out who the sender is and which org, what's going on with that org (`timeline`), and whether an open document already covers this.
   - It then does one of: creates a document, appends to one, changes a status, owner or due date, or decides nothing is needed.
   - It must cite sources. A document with no citation is rejected on write, like Ando's dreaming rule.
5. **Time.** `due_at` and `next_check_at` are set. The scheduler handles the rest.
6. **Nightly consolidation.**
   - merge duplicate documents and close stale ones;
   - refresh people and org pages and the org profile;
   - every rewrite keeps the previous revision, and human edits always win.

**Incident:** forty #incidents messages fold into one `incident` document. Status changes come from the thread, and the "who's on it" list is the people posting.

**Churn:** a cooling reply from a customer, plus complaints in a shared Slack channel, plus a cancelled meeting, fold into an `account` document with status `at-risk`. This is the cross-source case Ando can't do, because it has no email.

## Hard parts

- **Permissions decide the product, and with a team brain they're needed from day one.**
  - A shared brain built from DMs and personal inboxes leaks.
  - Rule: a document's visibility is narrowed to the people who can see every source it cites.
    - A mail thread is visible to the teammates who are on it.
    - A public Slack channel is visible to the workspace.
    - DMs and private channels are visible to their members.
  - When a new message would widen or narrow what a document cites, its visibility is recomputed.
  - An agent acting for a viewer only gets the documents that viewer can see. Mintlify-style pruning per viewer enforces this in the CLI.
  - Open: should a teammate's agent know a document *exists* (for example "Charlie owns the Northwind deck") without seeing the private sources behind it?
- **Slack terms.** Persistent indexes of Slack data run against the 2025-10 API terms. Documents derived from Slack carry that risk too. This is the same open question as in `slack-v1.md`, now bigger.
- **Hostile input.** Email and external Slack channels can carry instructions.
  - The step-4 agent may write documents but can't send.
  - Message bodies are wrapped as untrusted.
  - Content from untrusted sources is never promoted into the org profile.
  - Test with planted instructions.
- **Cost.** Opus on every message is too expensive. The Jev gate and intents carry the load, Opus runs on maybe 5–20% of messages, and nightly consolidation is batched.
- **Evals before scale.**
  - Replay our own mailbox and the test Slack workspace.
  - Hand-label the documents that should exist.
  - Score recall and precision of creation, duplicate rate, and how accurate due dates are.
  - Nobody publishes these numbers, so ours become an advantage.

## Phases

1. **B0 Read-only brain over mail.** `brain` CLI, filesystem, SQL views and `now.md` over the Gmail data we already sync, for every mailbox in an org, with per-viewer visibility from the start. Exposed to bring-your-own agents through the API and MCP. Shows whether agentic search beats what we have, using real mail. No Slack needed.
2. **B1 Documents.** `brain_docs` and revisions, sources, entities and visibility. Jev gate, then the Opus understand step. Corrections through agents.
3. **B2 Time.** Scheduler on `due_at` and `next_check_at`, intents, nightly consolidation.
4. **B3 Slack.** The Slack mirror feeds the same pipeline, with conversation units. Comes after customer interviews.
5. **B4 Open platform.** The same CLI over the API and MCP for bring-your-own agents, an agent inbox with acks, and standing orders.

## Open questions

- Can a teammate's agent see that a document exists when it can't see the sources behind it?
- How do bring-your-own agents get woken: an agent inbox with acks (Ando), webhooks, or both?
- Slack data retention against the API terms.
