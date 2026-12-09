# Bot send log

Every Slack message the Ledger bot actually posts gets one row in `ledger.bot_messages`. Only successful posts are recorded: a failed or refused send writes nothing, so a retry that finally succeeds leaves exactly one row. A recording failure is logged and swallowed; it never fails or repeats a send.

| Column | Meaning |
| --- | --- |
| `person_id` | Recipient person; null for channel posts and replies from unlinked users |
| `reason` | `inbox.realtime`, `inbox.digest`, `inbox.command`, `trigger`, `agent.reply`, `agent.unavailable`, `agent.refusal` |
| `refs` | Ask ids, or `[triggerId, fireId]` for triggers |
| `source_id`, `channel`, `ts`, `thread_ts` | Where it landed |
| `links` | Kinds of links in the text: `slack`, `linear`, `github`, `email`, `avazal`, `other` |
| `chars`, `body` | Length, and the exact posted text sealed under the Slack source key (`ledger.bot_messages:<org>:<id>`) |

The body is the text that went out. When a Slack preview is suppressed at send time (no workspace access, or the event is not visible to the recipient), the excerpt and permalink were never posted and are not logged.

Sends the bot did not make are not in this table. Look for them in `ledger.inbox_dms` (`outcome`, `reason`) and `ledger.fires` (`outcome`, `reason`), where `not_sent` and `unknown` mark misses.

Erasing a Slack source deletes its rows, and its key is destroyed with the source.

## Review queries

Noise: messages per person per day by reason.

```sql
select person_id, date_trunc('day', sent_at) as day, reason, count(*)
from ledger.bot_messages
where org_id = :org
group by 1, 2, 3
order by day desc, count desc;
```

Link coverage: share of pushes carrying a link back to the source.

```sql
select reason,
  count(*) as pushes,
  round(avg((links && array['slack','linear','github'])::int), 2) as with_source_link
from ledger.bot_messages
where org_id = :org and reason in ('inbox.realtime', 'inbox.digest', 'trigger')
group by reason;
```

Misses: pushes that were decided but not delivered.

```sql
select 'inbox_dms' as kind, outcome, reason, count(*)
from ledger.inbox_dms where org_id = :org and outcome in ('not_sent', 'unknown')
group by 2, 3
union all
select 'fires', outcome, reason, count(*)
from ledger.fires where org_id = :org and outcome in ('not_sent', 'unknown')
group by 2, 3
order by 1, 4 desc;
```

Agent replies against refusals and outages.

```sql
select date_trunc('day', sent_at) as day, reason, count(*)
from ledger.bot_messages
where org_id = :org and reason like 'agent.%'
group by 1, 2
order by day desc, reason;
```
