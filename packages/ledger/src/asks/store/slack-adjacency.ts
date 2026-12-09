import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { isAgentEvent } from "../../schema/agent-actor";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { liveAt, nativeReply, visible, wholeOrg } from "../../store/visible";
import { txRows } from "../../work/store/tx-rows";
import type { CueEvent } from "../cues/addressees";

const LATEST = Number.MAX_SAFE_INTEGER;
const ADJACENCY_SECONDS = 120;
const Adjacent = Schema.Struct({
  event: Schema.String,
  previous: Schema.String,
  root: Schema.String,
});

export const unaddressedPost = (event: CueEvent) =>
  event.type === "slack.message.posted" &&
  event.actor !== undefined &&
  !isAgentEvent(event) &&
  typeof event.data.channel === "string" &&
  event.data.parent === undefined &&
  Boolean(event.text) &&
  (event.data.mentions === undefined ||
    (Array.isArray(event.data.mentions) && event.data.mentions.length === 0));

export const adjacentSlackAsks = async (
  tx: LedgerTx,
  orgId: string,
  events: readonly CueEvent[],
  rootOf: (subject: string) => string
) => {
  const ids = events
    .filter(
      (event) =>
        unaddressedPost(event) && rootOf(event.subject) === event.subject
    )
    .map(({ id }) => id);
  if (ids.length === 0) {
    return new Map<string, typeof Adjacent.Type>();
  }
  const rows = await txRows(
    tx,
    Adjacent,
    sql`select f.id as event, p.id as previous, p.subject as root
      from ledger.events f
      cross join lateral (
        select e.id, e.subject, e.actor, e.occurred_at from ledger.events e
        where ${visible(wholeOrg(orgId), LATEST)}
          and e.type = 'slack.message.posted' and e.key_scope = f.key_scope
          and e.subject <> f.subject
          and e.occurred_at between f.occurred_at - make_interval(secs => ${ADJACENCY_SECONDS}) and f.occurred_at
          and not exists (
            select 1 from ledger.edges r where r.org_id = e.org_id and r.from_ref = e.id
              and r.rel = 'replies_to' and ${nativeReply("r")} and ${liveAt("r", LATEST)}
          )
        order by e.occurred_at desc, e.seq desc limit 1
      ) p
      where f.org_id = ${orgId} and f.id = any(${textArray(ids)})
        and split_part(f.key_scope, ':', 4) <> ''
        and p.actor = f.actor and p.occurred_at < f.occurred_at`
  );
  return new Map(rows.map((row) => [row.event, row]));
};
