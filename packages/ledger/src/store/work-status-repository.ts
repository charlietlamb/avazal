import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { Instant, Nullable } from "./event-columns";
import { textArray } from "./pg-array";
import { type Audience, liveAt, probe } from "./visible";

const MILESTONES = [
  "github.pull_request.opened",
  "github.pull_request.reopened",
  "github.pull_request.closed",
  "github.pull_request.merged",
  "github.issue.opened",
  "github.issue.reopened",
  "github.issue.closed",
  "github.review.approved",
  "github.review.changes_requested",
  "github.commit.pushed",
  "github.deployment.success",
  "github.deployment.failure",
  "github.deployment.error",
  "slack.deployment.succeeded",
  "slack.deployment.failed",
  "linear.issue.created",
  "linear.issue.moved",
  "vercel.deployment.succeeded",
  "vercel.deployment.failed",
];

export const StatusRow = Schema.Struct({
  status_id: Nullable(Schema.String),
  status_type: Nullable(Schema.String),
  status_body: Nullable(Schema.Uint8ArrayFromSelf),
  status_at: Nullable(Instant),
});
export type StatusRow = typeof StatusRow.Type;

export const statusColumns = sql`status.status_id, status.status_type, status.status_body, status.status_at`;

const mergedChain = (asOfSeq: number) => sql`exists (
  select 1 from ledger.work_members mm
  join ledger.events me on me.org_id = mm.org_id and me.subject = mm.subject
  where mm.org_id = w.org_id and mm.work_id = w.id and mm.kind = 'part_of' and ${liveAt("mm", asOfSeq)}
    and me.type = 'github.pull_request.merged' and me.seq <= ${asOfSeq}
)`;

export const statusJoin = (audience: Audience, asOfSeq: number) => sql`
  left join lateral (
    select e.id as status_id, e.type as status_type, e.body as status_body, e.occurred_at as status_at
    from ledger.work_members m
    join ledger.events e on e.org_id = m.org_id and e.subject = m.subject
    where m.org_id = w.org_id and m.work_id = w.id and m.kind in ('part_of', 'touches') and ${liveAt("m", asOfSeq)}
      and e.type = any(${textArray(MILESTONES)}) and ${probe.visible(audience, asOfSeq)}
    order by (e.type = 'github.commit.pushed' and ${mergedChain(asOfSeq)}) asc, e.occurred_at desc, e.seq desc limit 1
  ) status on true`;
