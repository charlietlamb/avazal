# Brain v1

Status: current proposed architecture. Supersedes the architectural assumptions in `company-brain.md`. Implementation is tracked separately in [the implementation plan](brain-v1-implementation.md).

Review copy: [Avazal Company Knowledge Architecture](https://chatgpt.com/space/page_97377e33958081919b570012b203307e). Keep accepted changes in this repository document; the Page is not automatically synchronized.

Earlier background: [Shared Knowledge and Agent Architecture](https://chatgpt.com/space/page_5575ff30d87c819182236eadcafc7af5) and [Knowledge Infrastructure Architecture and Product Experience](https://chatgpt.com/space/page_47a18ca13c188191a91028feeb53bc5d). Brain v1 supersedes conflicting proposals in these earlier documents.

**Avazal gives people and agents a shared, maintained understanding of the company.** Documents remain readable, operational records stay in their source systems, and agents retrieve the context they need through one API.

**Proposed architecture: Markdown and original files in S3; Postgres for identity, revisions, ownership, and dependencies; live MCP/API connections for operational data; background workers to keep derived knowledge aligned.** The same services power Avazal and external agents. This is the target design, not a claim that these capabilities are already implemented.

## The architecture at a glance

```mermaid
flowchart TD
    A["Documents, conversations and team decisions"] --> K["Versioned knowledge service"]
    C["CRM, Linear and other live systems"] <--> Q["Connector adapters"]
    K <--> R["Shared retrieval and query API"]
    Q <--> R
    R <--> B["Avazal brain and external agents"]
    B --> P["Proposed knowledge updates and actions"]
    P --> K
    P --> Q
    K --> M["Change tracking and memory maintenance"]
    Q --> M
    M --> K
```

Keep three layers distinct:

| Layer | Contains | Purpose |
| --- | --- | --- |
| Evidence | Source documents, messages, decisions, retained observations | Establish what was said, observed, or agreed |
| Maintained knowledge | Briefs, definitions, skills, selected memories | Preserve useful understanding with its supporting evidence |
| Task context | Relevant knowledge and live query results | Answer a particular question or perform a particular job |

A message proposing a launch delay is evidence of a proposal. It becomes an adopted commitment only when the decision is established.

## Storage and software

| Information | Format and home |
| --- | --- |
| Authored docs, decisions, skills, memory notes | Markdown; immutable encrypted revisions in AWS S3 |
| PDFs, images, rich documents | Originals in S3; extracted text as a separate, rebuildable representation |
| Identity, current revisions, owners, lifecycle state, dependencies | Structured records in Postgres |
| Avazal-owned structured data | Postgres tables for validated fields; JSONB for variable attributes |
| CRM and operational records | Live MCP or provider API queries; no routine CRM replica |
| Saved selections and live views | Source IDs or versioned query definitions in Postgres |
| Explicit snapshots and large results | JSON/CSV in S3; Parquet when analytical workloads justify it; temporary results expire |
| Search indexes | Derived from authorized content and rebuildable from source revisions |

Reuse the existing backend, KMS encryption, queues, and workers. Add knowledge, connector, retrieval, and maintenance services within that stack. Search must fit the existing encryption model; do not assume encrypted bodies support ordinary SQL full-text search.

**Start with S3.** Tigris remains an alternative if deployment or object-workspace requirements justify a change. Archil becomes useful when persistent filesystem workloads are demonstrated. SQLite or DuckDB can serve scoped analysis jobs. None is required for the initial shared knowledge service.

No dedicated graph database is required. Store explicit links and dependencies in Postgres. Evaluate semantic search against real retrieval failures before selecting additional search infrastructure.

## Flexible content with precise metadata

Every item has a stable ID, source reference, revision, format, and scope. Maintained knowledge also records its evidence, owner, and lifecycle information. Teams can add new document types without defining a universal company schema.

Keep these dimensions separate:

| Dimension | What it tells us |
| --- | --- |
| Provenance | Original source, author or agent, and supporting revisions |
| Time | When observed, when checked, and when the information applies |
| Authority | Proposal, personal view, adopted decision, or derived interpretation |
| Freshness | Supported by checked inputs, needs validation, or source unavailable |
| Disagreement | Whether competing evidence or views remain unresolved |
| Lifecycle | Active, superseded, or retired |

A current decision can still have dissent. A review deadline passing means “needs checking,” not “false.” A recent edit does not automatically make a document authoritative.

Use stable provider IDs for accounts, tickets, and documents. Names are search aids. Cross-system identity matches need evidence; ambiguous matches remain unresolved.

Agents may see a filesystem-style view:

```text
/company/overview.md
/teams/sales/definitions.md
/projects/launch/brief.md
/decisions/launch-date.md
/skills/renewal-review.md
/memory/accounts/acme.md
/views/renewals-next-month.json
```

These are navigable views over managed items. Paths can change without changing identity. Postgres owns lifecycle metadata; file headers can display it without creating a second independently editable source of truth.

## How agents find and use context

Expose the same operations through an HTTP API and Avazal MCP:

| Operation | Behavior |
| --- | --- |
| Discover and describe | Find sources, skills, datasets, schemas, and supported capabilities |
| Search | Retrieve relevant narrative evidence |
| Read | Expand a document, section, revision, or stored result |
| Query | Filter, sort, count, and aggregate structured populations |
| Save | Propose or publish versioned knowledge, selections, views, and snapshots |
| Act | Apply a separate, explicit change to an external system |

Start each agent with a small map of available context. Let it explore progressively. Large outputs return a preview plus a reference to the full result.

Every result includes source, observation time, material freshness issues, coverage, and continuation details. “No evidence found,” “source unavailable,” and “complete query returned zero” are different outcomes.

MCP supplies connectivity, not guaranteed query completeness. Connector adapters must describe pagination, filtering, aggregation, and history capabilities. Unsupported exact queries remain unsupported rather than silently becoming fuzzy searches.

Definitions such as “important customer” live in readable documentation, linked to executable filters where appropriate. Preserve currencies, timezones, missing-value rules, and definition versions.

## Memory and how it stays aligned

Memory is selected knowledge worth carrying between tasks. Markdown suits most memory notes; the lifecycle around the notes makes them dependable.

| Memory | Example | Lifetime |
| --- | --- | --- |
| Working state | Task progress and unresolved questions | Short-lived; sufficient to resume |
| Experience | What happened during an escalation | Dated historical account |
| Current understanding | Why an account is concerned | Revisited as evidence changes |
| Preference | How a team wants updates written | Scoped to that team; corrected explicitly |
| Procedure | How to prepare a renewal review | Versioned skill with applicable conditions |
| Retrieval guidance | Which field contains the contractual renewal date | Updated when systems or definitions change |

Prefer remembering where volatile values live and how to interpret them. Fetch the actual renewal date from the CRM when needed.

**Memory lifecycle:** capture a candidate, check existing knowledge, attach evidence, establish scope and status, then publish or propose. An explicit personal preference can be saved immediately. An inferred company policy cannot become official through agent confidence alone.

Background consolidation combines duplicates and improves organization. It rereads supporting evidence rather than endlessly summarizing previous summaries. Agent-generated copies do not count as independent corroboration.

Keep durable correction records so a rejected inference is not recreated from the same old conversation. A correction changes the interpretation; it need not rewrite historical evidence. Preserve versions and support replacement or retirement.

## Freshness and invalidation

Use three complementary mechanisms:

1. **Observe changes.** Webhooks where supported, incremental polling otherwise, and periodic reconciliation to recover missed events.
2. **Invalidate affected knowledge.** Record a new source revision and mark dependent notes, briefs, indexes, and pending work as needing validation.
3. **Validate at use.** Recheck volatile or consequential information before answering or acting when its age or state requires it.

Maintenance workers compare changed evidence with affected knowledge. They may refresh a factual summary automatically, preserve competing views, or prepare a proposed change for the responsible owner.

Dependencies initially operate at document or memory-note level. Track source revision references and query observations. Add section-level tracking only if broad invalidation becomes costly.

A statement such as “no blockers are open” depends on a query population. A newly created issue can invalidate it even though no previously cited document changed. Retain the query definition, refresh on relevant activity where supported, and recheck before consequential use.

Live systems cannot provide history they never retained. Store explicit snapshots when future historical analysis is required. Cross-system reads carry individual observation times, not an invented atomic snapshot.

Refresh frequently used, volatile knowledge first. Coalesce bursts of changes, refresh less-used items on demand, and schedule reviews for time-sensitive material. An unobserved decision or disconnected source cannot be guaranteed current.

## Disagreement and ownership

| Situation | System behavior |
| --- | --- |
| A decision is explicitly replaced | Update the current position; preserve the old decision and rationale |
| Teams use different definitions | Retain scoped definitions |
| Someone suggests a change | Preserve it as a proposal |
| People disagree about a forecast | Attribute the views; expose uncertainty |
| A policy has an exception | Retain the default and the exception’s conditions |
| Systems disagree on a value | Apply the relevant documented source rule or flag the conflict |

Newest does not automatically win. Repetition does not establish truth. Models can identify contradictions and draft resolutions; organizational agreement requires evidence.

Separate the **maintainer**, who keeps a document useful, from the **decision owner**, who settles the underlying policy or commitment. Inherit defaults from teams or collections, with explicit exceptions for important items.

When ownership changes, transfer unresolved reviews. Show a prioritized maintenance inbox with proposed fixes and affected work. Routine updates should run automatically; ambiguous decisions go to the relevant owner.

## One workflow end to end

**Request:** “Which important customers are affected by the delayed launch, and draft updates?”

1. Read the definition of important customers and query the CRM.
2. Retrieve the adopted launch decision, current Linear status, and relevant account commitments.
3. Assemble evidence with dates, sources, and unresolved disagreements.
4. Draft customer-specific updates and retain the input revisions.
5. If the launch changes again, mark the drafts as needing review.
6. Before sending, recheck material inputs and the intended action.
7. Save a useful lesson only if it adds durable context beyond the existing evidence.

Saving “100 key customers” also needs an explicit meaning: a **selection** freezes membership, a **live view** reruns its rules, and a **snapshot** preserves observed values.

## Reliable writes and execution

All writes, including sandbox file edits, go through the versioned knowledge service.

Upload an immutable object first. Then transactionally advance the Postgres revision pointer and record dependencies plus queued maintenance work. Failed commits leave the previous revision active; orphaned objects can be cleaned later.

Require the expected base revision for edits. Recheck source revisions before publishing a generated update. Concurrent edits preserve competing proposals rather than overwriting newer work.

Workers deduplicate events and reject obsolete index updates. Retrieval checks current revision state so stale search entries do not silently become current evidence. Provider actions use preconditions and idempotency where supported; uncertain timeouts are reconciled before retrying.

Source deletion, lost access, and disconnection are distinct states. Apply explicit retention to copies and derivatives, and preserve deletion records through restore. Permissions remain an implementation requirement, but their detailed model is outside this document’s focus.

## Product and delivery

Present **Knowledge, Connections, and Ask**, with saved lists and views available alongside documents. Add a focused **Needs attention** view for unresolved maintenance.

Show “Live from CRM,” “Team decision,” and “Agent interpretation” where the distinction matters. Keep provenance, revision history, and query details expandable. Users should understand the answer without understanding storage technology.

| Stage | Deliverable | Proof |
| --- | --- | --- |
| Foundation | Versioned documents, references, source adapters, API/MCP retrieval | Both Avazal and an external agent answer from traceable evidence |
| Live context | Exact queries, definitions, selections, views, snapshots | Correct membership and explicit incomplete results |
| Maintained memory | Candidate capture, corrections, dependencies, reconciliation | Source changes invalidate affected knowledge; rejected memories stay rejected |
| Action loop | One useful provider action and draft revalidation | Changed inputs are caught; retries do not duplicate effects |

Test event sequences: a launch changes after drafting; a new blocker appears; a proposal conflicts with policy; an owner leaves; a connector disconnects; two agents edit concurrently; an action succeeds before timing out.

Measure evidence accuracy, qualifying records missed, stale conclusions used, correction recurrence, maintenance burden, latency, and cost. Expand connectors and automation after these workflows are reliable.

## Evidence informing the design

These first-party sources support the patterns below. The specific architecture choices above are Avazal’s proposed design.

| Source | Relevant finding |
| --- | --- |
| [OpenAI data agent, January 2026](https://openai.com/index/inside-our-in-house-data-agent/) | Combines institutional knowledge, annotations, memory, and runtime queries |
| [Cursor, January 2026](https://cursor.com/blog/dynamic-context-discovery) | Discovers files, tools, and large results progressively |
| [Glean, February 2026](https://www.glean.com/blog/how-do-you-build-a-context-graph) | Emphasizes connectors, identity, and changing activity; its graph approach is one implementation |
| [Notion, February 2026](https://www.notion.com/blog/how-notion-uses-custom-agents) | Connects shared documentation to recurring questions and task creation |
| [Microsoft Research, March 2026](https://www.microsoft.com/en-us/research/blog/from-raw-interaction-to-reusable-knowledge-rethinking-memory-for-ai-agents/) | Studies extracting reusable facts and skills from interaction history; benchmark findings do not establish a company-wide architecture |
| [Anthropic, April 2026](https://claude.com/resources/articles/claude-managed-agents-memory) | Provides file-based memory with provenance, version history, and rollback |
| [OpenAI memory, June 2026](https://openai.com/index/chatgpt-memory-dreaming/) | Uses background synthesis to address memory freshness and relevance; company knowledge adds ownership and disagreement requirements |

