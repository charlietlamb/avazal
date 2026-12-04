# Ledger linking scenario catalogue

These are proposed synthetic cases unless marked GitHub provenance. Names and
message excerpts in the synthetic rows are fictional, not workspace exports.
**ID** means the focal event carries an explicit identifier; **free** means
it does not, even if an earlier event does. The listed target belongs to the
named item unless marked separate. **Abstain** means no exact target or no
link at all, as stated. Earlier chat, later edits and deployment manifests
should be evaluated as distinct evidence, not silently folded into focal text.

## Regressions, exposure and recovery

| Case | Event chain and focal event | Truth: item; exact edge | Hard part and resolving signal |
| --- | --- | --- | --- |
| R1 · free | Ayush merges focus restoration in `web`; 20 min after deploy, “Esc puts the cursor behind the modal again” in #help-web. | Focus restoration; message discusses focus PR. | Another modal PR merged nearby; match the focus symptom and shipped SHA. |
| R2 · free | Lina ships attachment streaming; 8h later in #support “the progress stays at 99% on a flaky train connection.” | Attachment streaming; message discusses upload PR. | Progress vocabulary overlaps a sync PR; upload path and intermittent network discriminate. |
| R3 · free | A timezone parsing patch merges Thursday. On Friday, the on-call in #billing reports “renewals after midnight get counted twice.” | Renewal date parsing; message discusses date PR. | Past the graph window; semantics should still retrieve it, with time as soft evidence. |
| R4 · free | A warm cache builds on a Friday merge; Monday in #ops Marcus reports a blank organization after switching accounts. | Session-cache regression; message discusses cache PR. | Cold starts and unrelated Friday merges compete; match the invalidation path, not recency alone. |
| R5 · free | Two releases both ship auth changes. On-call says in #release “it broke after the second push,” 15 min after rollout. | Second rollout's affected item if the thread names the symptom; abstain on exact PR without it. | Chronology disambiguates releases, not the PR inside a multi-change rollout. |
| R6 · ID | Nia opens a rollback in `api` marked “Revert #48”; 10 min later QA says invite acceptance is back. | Invite fix; rollback refs #48; QA discusses the invite item, abstain on exact PR unless it names the rollback. | Recovery and original cause are different edges despite belonging together. |
| R7 · free | Before a deployment, Pat reports “search results flash twice”; another PR mentioning the flash merges that evening. | No link to the later PR. | Future evidence cannot change an as-of decision; pre-existing symptom is a negative control. |

## Conversation, planning and handoff

| Case | Event chain and focal event | Truth: item; exact edge | Hard part and resolving signal |
| --- | --- | --- | --- |
| C1 · free | Mira links a metering PR in #account-escalations; after two replies, Jo says “Can we bump this before the call?” | Metering credit; reply discusses linked PR. | The thread parent supplies the only target; unrelated earlier posts must not override it. |
| C2 · free | In #service-desk, Andre describes losing booked wheelchair seats; two hours later Jo asks from a new root “Who can take the blocker?” | Reservation preservation; message discusses reservation PR. | Same channel, different thread; use the earlier specific blocker, not the channel name alone. |
| C3 · free | Ruth describes restoring canvas zoom in #illustration and #desk-check; later says “I can take mine” in #planning. | Canvas zoom; message discusses zoom PR. | Author history competes with channel context about a different change. |
| C4 · free | Teo links catalog import in a parent message. A reply says “Different issue: exporting is what fails.” | Export issue if independently supported; no link to import. | Explicit topic switch beats parent context. |
| C5 · free | At standup, Asha says “still on the importer,” after working on two importers in different repositories. | Abstain on both levels. | Author and topic are shared; neither identifies the work. |
| C6 · free | In #design, Omar proposes moving pagination below the filter. Two weeks later an opened PR changes only keyboard focus on the pagination controls. | Related distinct accessibility item; no same-item link to design proposal. | Common component and author do not mean same work. |
| C7 · free | Design agrees to keep agent search backdrop during composer swap; next week, Ray opens a PR implementing just that transition. | Composer transition; PR discusses/refs the design decision only if reverse Slack targets are supported; otherwise record exact edge as out of shortlist. | Direction and delayed paraphrase, not entity overlap. |
| C8 · ID | Alex plans ENG-12 in Linear, opens `cli` PR “Fixes ENG-12,” and QA posts the PR link in #releases three hours later. | CLI retry policy; PR implements ticket; QA discusses PR. | Three event types should not collapse into one undirected edge. |
| C9 · free | Priya hands cancellation work to Mo in #planning; Mo's PR lands the next day. Earlier Priya owned two cancellation tickets. | Cancel pending export; conversation discusses the export ticket if earlier message names it; abstain on exact PR as of handoff. | Ownership changes; future PR still unavailable. |
| C10 · ID | In #eng, Zoe says “Fixes ENG-12” from a PR with no Linear connection; the string is otherwise unresolvable. | No verified work-item or exact ticket link; retain the reference as evidence. | Identifier exists in text, but no trusted target exists in the inventory. |

## Specificity, incident response and duplicates

| Case | Event chain and focal event | Truth: item; exact edge | Hard part and resolving signal |
| --- | --- | --- | --- |
| S1 · free | An export item has separate worker and dashboard PRs. After both merge, QA in #exports says “Queued rows never start.” | Export item; QA discusses worker PR. | Both are right at item level; only worker owns the symptom. |
| S2 · free | Same two PRs; support posts “Export still feels slow” without reproduction. | Export item; abstain on exact PR. | Evidence resolves the item but not either sibling. |
| S3 · ID | Ravi posts “#12 looks good” where two connected repositories each have #12. | Abstain on both unless the thread or URL provides scope. | A bare number is a cue, not an acceptance rule. |
| S4 · ID | Sam pastes `infra#12` in a Slack reply and says “not this one, the queueer is the problem.” | No link to `infra#12`; identify queue work only if corroborated. | Negation defeats a scoped explicit mention. |
| S5 · free | A release deploys retry, token cleanup and metrics. In #release Ish says “rollback the metrics just shipped.” | Metrics item; exact metrics PR only if manifest plus description identifies it. | The deploy ships all three; the chat addresses one. |
| S6 · free | Incident lead in #incident says “stop the nightly fan-out; partner endpoint is rate-limiting.” Deploy contains fan-out and endpoint retry changes. | Rate-limit response; incident discusses fan-out issue, separate deploy ships edges. | Symptom, mitigation and trigger are distinct; endpoint nouns alone mislead. |
| S7 · free | Alex writes “two teams saw this again” in #incident after earlier owners tracked the same invitation failure in Linear. | Invitation incident item; message discusses canonical incident ticket. | Duplicate may be same incident, but needs matching cohort and failure evidence. |
| S8 · ID | Elise opens a new ticket for offline resend and links the completed online resend task as “follow-up.” | New offline item; ticket refs the old issue, no same-item merge. | Explicit relatedness is not shared membership. |
| S9 · free | Support relays “our customer's export stalls at 100%” in #support; prior notes say the stalled export is mobile-only. | Mobile export completion; message discusses mobile fix. | Reporter differs from author and no original transcript is needed; preserve platform distinction. |
| S10 · free | Same support message, no platform or reproduction; mobile and browser each have independent completion bugs. | Abstain on both levels. | Shared symptom without scope is insufficient. |
| S11 · ID | Weekly standup calls out `web#31` and `infra#42`, and explicitly postpones `web#33`. | Two items; message touches #31 and #42 only. | Multi-label selection with negation; wrong single-choice behavior misses a true edge. |
| S12 · free | Two concurrent teams use “sync,” “delta” and “cursor” for calendar and database. A #calendar report concerns recurring events after timezone changes. | Calendar cursor item; message discusses calendar PR. | Lexical decoy has stronger token overlap; distinguish behavior and product surface. |
| S13 · free | Maya accidentally cross-posts a vague “all green now” in #deploy after unrelated fixes land together. | Abstain on both levels. | Context proximity alone must not create a relation. |

## GitHub provenance anchors

The GitHub rows below use repository references as provenance for scenario
shapes, not as labelled Slack/work-item test cases. The first is a verified
chain; the second illustrates a design follow-up. No private Slack text or workspace tasks are included.

| Case | Event chain | Truth available from GitHub | Hard part and resolving signal |
| --- | --- | --- | --- |
| G1 · ID | [#890](https://github.com/charlietlamb/avazal/pull/890) adds a session cache; [#919](https://github.com/charlietlamb/avazal/pull/919) explains and fixes a cache regression. | #919 refs #890; no Slack or item membership label. | The follow-up names the introduction; regression shape informs R4 without copying private event text. |
| G2 · ID | [#1240](https://github.com/charlietlamb/avazal/pull/1240) lands the original linking benchmark; [#1265](https://github.com/charlietlamb/avazal/pull/1265) revisits the link model using its evidence. | Design follow-up provenance; no shared-membership label. | Design discussion and an implementation benchmark may be related without being the same work. |
