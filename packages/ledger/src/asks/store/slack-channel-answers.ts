import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { appendLinksTx } from "../../links/store/link-repository";
import { LinkAssertion } from "../../schema/link";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import {
  channelReplyEdit,
  effectiveEdge,
  liveAt,
  nativeReply,
  probe,
  SLACK_CHANNEL_REPLY,
  visible,
  wholeOrg,
} from "../../store/visible";
import { txRows } from "../../work/store/tx-rows";
import type { CueEvent } from "../cues/addressees";
import { ASK_POLICY } from "../judge/judge-call";
import { unaddressedPost } from "./slack-adjacency";

const LATEST = Number.MAX_SAFE_INTEGER;
const WINDOW_SECONDS = 10 * 60;

const Nearby = Schema.Struct({
  event: Schema.String,
  previous: Schema.String,
  root: Schema.String,
});

export const slackAnswerCandidates = (
  tx: LedgerTx,
  orgId: string,
  events: readonly CueEvent[]
) => {
  const ids = events
    .filter((event) => event.sourceKind === "slack" && unaddressedPost(event))
    .map(({ id }) => id);
  if (ids.length === 0) {
    return Promise.resolve([]);
  }
  return txRows(
    tx,
    Nearby,
    sql`with cursor as (
        select coalesce((select seq from ledger.ask_cursors where org_id = ${orgId}), 0) as seq
      )
      select f.id as event, e.id as previous, e.subject as root
      from ledger.events f
      cross join cursor
      join ledger.events e on e.org_id = f.org_id and e.key_scope = f.key_scope
      where f.org_id = ${orgId} and f.id = any(${textArray(ids)})
        and split_part(f.key_scope, ':', 4) <> ''
        and not exists (${channelReplyEdit(sql`f`, LATEST)})
        and e.type = 'slack.message.posted' and e.actor <> f.actor and e.subject <> f.subject
        and e.occurred_at >= f.occurred_at - make_interval(secs => ${WINDOW_SECONDS})
        and e.occurred_at < f.occurred_at
        and (e.seq > cursor.seq or exists (
          select 1 from ledger.asks a
          where a.org_id = e.org_id and a.addressee = f.actor and a.kind = 'reply'
            and a.root = e.subject and a.last_event_id = e.id and a.until_seq is null
        ))
        and ${visible(wholeOrg(orgId), LATEST)}
        and not exists (
          select 1 from ledger.edges r where r.org_id = e.org_id and r.from_ref = e.id
            and r.rel = 'replies_to' and r.until_seq is null and ${nativeReply("r")}
        )
        and not exists (
          select 1 from ledger.edges ack
          join ledger.events prior on prior.org_id = ack.org_id and prior.id = ack.from_ref
          where ack.org_id = e.org_id and ack.rel = 'replies_to'
            and ((ack.to_ref = e.id and ack.basis = ${SLACK_CHANNEL_REPLY})
              or (ack.to_ref = e.subject and ${nativeReply("ack")}))
            and prior.type = 'slack.message.posted' and prior.key_scope = e.key_scope
            and prior.actor = f.actor
            and (prior.occurred_at, prior.seq) > (e.occurred_at, e.seq)
            and (prior.occurred_at, prior.seq) < (f.occurred_at, f.seq)
            and ${liveAt("ack", LATEST)} and ${effectiveEdge("ack", LATEST)}
            and ${probe.visibleEvent(wholeOrg(orgId), LATEST, sql`prior.id`)}
        )`
  );
};

const decode = Schema.decodeUnknownSync(LinkAssertion);

export const linkChannelAnswer = async (
  tx: LedgerTx,
  orgId: string,
  reply: string,
  ask: string,
  confidence: number
) => {
  const published = await txRows(
    tx,
    Schema.Struct({ id: Schema.String }),
    sql`select e.id from ledger.events e
      join ledger.events a on a.org_id = e.org_id and a.id = ${ask}
      where e.id = ${reply} and a.key_scope = e.key_scope
        and ${visible(wholeOrg(orgId), LATEST)}
        and ${probe.visibleEvent(wholeOrg(orgId), LATEST, sql`a.id`)}
        and not exists (${channelReplyEdit(sql`e`, LATEST)})`
  );
  if (published.length === 0) {
    return 0;
  }
  const { seq } = await appendLinksTx(tx, orgId, [
    decode({
      from: reply,
      to: ask,
      rel: "replies_to",
      op: "assert",
      tier: "auto",
      confidence,
      method: SLACK_CHANNEL_REPLY,
      linkerVersion: ASK_POLICY,
      evidence: [{ eventId: reply }, { eventId: ask }],
    }),
  ]);
  return seq;
};
