import { type SQL, sql } from "drizzle-orm";
import { Schema } from "effect";
import { STATED_TYPE_PREFIX, typedLifecycle } from "../work/lifecycle-state";
import { Nullable } from "./event-columns";
import type { LedgerReader } from "./ledger-db";
import { textArray } from "./pg-array";
import { select } from "./store-call";
import { type Audience, liveAt, probe } from "./visible";

import type { WorkScope } from "./work-repository";

export const DEPLOYED = [
  "github.deployment.success",
  "slack.deployment.succeeded",
];
export const DEPLOY_FAILED = [
  "github.deployment.failure",
  "github.deployment.error",
  "slack.deployment.failed",
];
const TERMINAL_DEPLOYMENT = [...DEPLOYED, ...DEPLOY_FAILED];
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
});
export type HeadlineRow = typeof HeadlineRow.Type;

export const headlineColumns = sql`head.head_id, head.head_type, head.head_body, deploy.deploy_id, deploy.deploy_type, moved.moved_after_deploy, change.open_change`;

export const headlineJoin = (
  audience: Audience,
  asOfSeq: number,
  check = probe.visible
): SQL => sql`
  left join lateral (
    select e.id as head_id, e.type as head_type, e.body as head_body from ledger.events e
    where e.subject = w.anchor and ${check(audience, asOfSeq)}
    order by ${definesStateSql} desc, e.occurred_at desc, e.seq desc limit 1
  ) head on true
  left join lateral (
    select e.id as deploy_id, e.type as deploy_type, e.occurred_at as deploy_at, e.seq as deploy_seq from ledger.work_members m
    join ledger.events e on e.org_id = m.org_id and e.subject = m.subject
    where m.org_id = w.org_id and m.work_id = w.id and m.kind in ('part_of', 'touches') and ${liveAt("m", asOfSeq)}
      and e.type = any(${textArray(TERMINAL_DEPLOYMENT)}) and ${check(audience, asOfSeq)}
    order by e.occurred_at desc, e.seq desc limit 1
  ) deploy on true
  cross join lateral (
    select exists (
      select 1 from ledger.events e
      where e.subject = w.anchor and e.type = any(${textArray(STATE_MOVES)}) and ${check(audience, asOfSeq)}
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
          where e.subject = m.subject and e.type = any(${textArray(CHANGE_LIFECYCLE)}) and ${check(audience, asOfSeq)}
          order by e.occurred_at desc, e.seq desc limit 1
        ) = any(${textArray(OPEN_CHANGE)})
    ) as open_change
  ) change`;

const LinearStateRow = Schema.Struct({
  id: Schema.String,
  subject: Schema.String,
  body: Schema.Uint8ArrayFromSelf,
});

export const linearStateRows = (
  db: LedgerReader,
  scope: WorkScope,
  subjects: readonly string[]
) =>
  select(
    db,
    LinearStateRow,
    sql`select e.id, e.subject, e.body from ledger.events e
      where e.subject = any(${textArray(subjects)}) and starts_with(e.type, ${STATED_TYPE_PREFIX})
        and ${probe.visible(scope, scope.asOfSeq)}
      order by e.subject, e.occurred_at desc, e.seq desc`
  );
