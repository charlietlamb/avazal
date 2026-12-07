import { type SQL, sql } from "drizzle-orm";
import { Schema } from "effect";
import { STATED_TYPE_PREFIX, typedLifecycle } from "../work/lifecycle-state";
import { Nullable } from "./event-columns";
import { textArray } from "./pg-array";
import { type Audience, liveAt, visible } from "./visible";

export const DEPLOYED = "github.deployment.success";
export const DEPLOY_FAILED = [
  "github.deployment.failure",
  "github.deployment.error",
];
const TERMINAL_DEPLOYMENT = [DEPLOYED, ...DEPLOY_FAILED];
const STATE_MOVES = [
  "linear.issue.moved",
  "github.pull_request.reopened",
  "github.issue.reopened",
];
const CHANGE_LIFECYCLE = typedLifecycle.filter((type) =>
  type.startsWith("github.pull_request.")
);
const OPEN_CHANGE = [
  "github.pull_request.opened",
  "github.pull_request.reopened",
];

export const definesState = (type: string) =>
  typedLifecycle.includes(type) || type.startsWith(STATED_TYPE_PREFIX);

const definesStateSql = sql`(e.type = any(${textArray(typedLifecycle)}) or starts_with(e.type, ${STATED_TYPE_PREFIX}))`;

export const HeadlineRow = Schema.Struct({
  head_id: Nullable(Schema.String),
  head_type: Nullable(Schema.String),
  head_body: Nullable(Schema.Uint8ArrayFromSelf),
  deploy_id: Nullable(Schema.String),
  deploy_type: Nullable(Schema.String),
  moved_after_deploy: Schema.optionalWith(Schema.Boolean, {
    default: () => false,
  }),
  open_change: Schema.Boolean,
  origin_id: Nullable(Schema.String),
  origin_body: Nullable(Schema.Uint8ArrayFromSelf),
});
export type HeadlineRow = typeof HeadlineRow.Type;

export const headlineColumns = sql`head.head_id, head.head_type, head.head_body, deploy.deploy_id, deploy.deploy_type, moved.moved_after_deploy, change.open_change, origin.origin_id, origin.origin_body`;

export const headlineJoin = (audience: Audience, asOfSeq: number): SQL => sql`
  left join lateral (
    select e.id as head_id, e.type as head_type, e.body as head_body from ledger.events e
    where e.subject = w.anchor and ${visible(audience, asOfSeq)}
    order by ${definesStateSql} desc, e.occurred_at desc, e.seq desc limit 1
  ) head on true
  left join lateral (
    select e.id as origin_id, e.body as origin_body from ledger.events e
    where e.subject = w.anchor and ${visible(audience, asOfSeq)}
    order by e.occurred_at, e.seq limit 1
  ) origin on true
  left join lateral (
    select e.id as deploy_id, e.type as deploy_type, e.occurred_at as deploy_at, e.seq as deploy_seq from ledger.work_members m
    join ledger.events e on e.org_id = m.org_id and e.subject = m.subject
    where m.org_id = w.org_id and m.work_id = w.id and m.kind in ('part_of', 'touches') and ${liveAt("m", asOfSeq)}
      and e.type = any(${textArray(TERMINAL_DEPLOYMENT)}) and ${visible(audience, asOfSeq)}
    order by e.occurred_at desc, e.seq desc limit 1
  ) deploy on true
  cross join lateral (
    select exists (
      select 1 from ledger.events e
      where e.subject = w.anchor and e.type = any(${textArray(STATE_MOVES)}) and ${visible(audience, asOfSeq)}
        and (e.occurred_at, e.seq) > (deploy.deploy_at, deploy.deploy_seq)
    ) as moved_after_deploy
  ) moved
  cross join lateral (
    select exists (
      select 1 from ledger.work_members m
      where m.org_id = w.org_id and m.work_id = w.id and m.kind = 'part_of' and ${liveAt("m", asOfSeq)}
        and m.subject like 'github:%/pull/%'
        and (
          select e.type from ledger.events e
          where e.subject = m.subject and e.type = any(${textArray(CHANGE_LIFECYCLE)}) and ${visible(audience, asOfSeq)}
          order by e.occurred_at desc, e.seq desc limit 1
        ) = any(${textArray(OPEN_CHANGE)})
    ) as open_change
  ) change`;
