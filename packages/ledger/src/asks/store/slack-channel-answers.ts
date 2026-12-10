import { ASKS_THRESHOLD } from "@avazal/asks/ask-questions";
import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { WORK_REQUEST } from "../../links/extract/work-request";
import { appendLinksTx } from "../../links/store/link-repository";
import { LinkAssertion } from "../../schema/link";
import { openBody } from "../../store/event-body";
import { Nullable } from "../../store/event-columns";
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
import { type Run, txRows } from "../../work/store/tx-rows";
import type { CueEvent } from "../cues/addressees";
import {
  linearIssueId,
  workResolveCueOf,
  workResolveTypes,
} from "../cues/resolve-cues";
import { ASK_POLICY } from "../judge/judge-call";
import { unaddressedPost } from "./slack-adjacency";

const LATEST = Number.MAX_SAFE_INTEGER;
export const SLACK_ANSWER_WINDOW_SECONDS = 10 * 60;

const Nearby = Schema.Struct({
  event: Schema.String,
  previous: Schema.String,
  root: Schema.String,
  acknowledged: Schema.Boolean,
  move: Nullable(Schema.String),
  move_type: Nullable(Schema.String),
  move_body: Nullable(Schema.Uint8ArrayFromSelf),
  anchor: Nullable(Schema.String),
  anchor_body: Nullable(Schema.Uint8ArrayFromSelf),
});

const nativeThreadOf = (alias: "f" | "asked") => {
  const event = sql.raw(alias);
  return sql`select 1 from ledger.edges r
    where r.org_id = ${event}.org_id and r.from_ref = ${event}.id
      and r.rel = 'replies_to' and ${nativeReply("r")}
      and ${liveAt("r", LATEST)} and ${effectiveEdge("r", LATEST)}`;
};

export const latestOpenAsk = (poster: "f" | "candidate") => {
  const event = sql.raw(poster);
  return sql`(select e.id from ledger.asks a
    join ledger.events e on e.org_id = a.org_id and e.id = a.last_event_id
    where a.org_id = ${event}.org_id and a.addressee = ${event}.actor
      and a.kind = 'reply' and a.until_seq is null and a.root = e.subject
      and e.key_scope = ${event}.key_scope and e.type = 'slack.message.posted'
      and e.occurred_at < ${event}.occurred_at
    order by e.occurred_at desc, e.seq desc limit 1)`;
};

const dataOf = (run: Run, orgId: string, id: string, body: Uint8Array) =>
  run(
    Effect.map(
      openBody(orgId, id, body),
      (opened) => Option.getOrUndefined(opened)?.data
    )
  );

const eligibleAfterAcknowledgement = async (
  run: Run,
  orgId: string,
  rows: readonly (typeof Nearby.Type)[]
) => {
  const first = rows[0];
  const anchor =
    first?.anchor && first.anchor_body
      ? linearIssueId(await dataOf(run, orgId, first.anchor, first.anchor_body))
      : undefined;
  for (const row of rows) {
    if (!row.acknowledged) {
      return true;
    }
    const { move, move_type: type, move_body: body } = row;
    if (!(move && type && body)) {
      continue;
    }
    const linear = type === "linear.issue.moved";
    const data = linear ? await dataOf(run, orgId, move, body) : undefined;
    if (linear && (anchor === undefined || linearIssueId(data) !== anchor)) {
      continue;
    }
    const cue = workResolveCueOf(type, data);
    if (cue !== undefined) {
      return cue !== "open";
    }
  }
  return false;
};

const candidatesOf = async (
  tx: LedgerTx,
  run: Run,
  orgId: string,
  ids: readonly string[],
  cursor?: number
) => {
  if (ids.length === 0) {
    return [];
  }
  const unprocessed =
    cursor === undefined ? sql`false` : sql`e.seq > ${cursor}`;
  const rows = await txRows(
    tx,
    Nearby,
    sql`select f.id as event, asked.id as previous, asked.subject as root,
        prior.seq is not null as acknowledged, move.id as move, move.type as move_type, move.body as move_body,
        move.anchor, move.anchor_body
      from ledger.events f
      join lateral (
        select e.org_id, e.id, e.seq, e.subject, e.actor, e.key_scope, e.occurred_at
        from ledger.events e
        where e.org_id = f.org_id and e.key_scope = f.key_scope
          and e.type = 'slack.message.posted'
          and e.actor <> f.actor and e.subject <> f.subject
          and e.occurred_at >= f.occurred_at - make_interval(secs => ${SLACK_ANSWER_WINDOW_SECONDS})
          and e.occurred_at < f.occurred_at
          and (${unprocessed} or exists (
            select 1 from ledger.asks a
            where a.org_id = e.org_id and a.addressee = f.actor and a.kind = 'reply'
              and a.root = e.subject and a.last_event_id = e.id and a.until_seq is null
          ))
        union
        select e.org_id, e.id, e.seq, e.subject, e.actor, e.key_scope, e.occurred_at
        from ledger.events e
        where e.org_id = f.org_id and e.id = ${latestOpenAsk("f")}
          and e.actor <> f.actor and e.subject <> f.subject
      ) asked on true
      left join lateral (
        select e.occurred_at, e.seq from ledger.edges ack
        join ledger.events e on e.org_id = ack.org_id and e.id = ack.from_ref
        where ack.org_id = asked.org_id and ack.rel = 'replies_to'
          and ((ack.to_ref = asked.id and ack.basis = ${SLACK_CHANNEL_REPLY})
            or (ack.to_ref = asked.subject and ${nativeReply("ack")}))
          and e.type = 'slack.message.posted' and e.key_scope = asked.key_scope
          and (e.actor = f.actor or (
            e.actor <> asked.actor
            and exists (
              select 1 from ledger.asks a
              where a.org_id = asked.org_id and a.addressee = f.actor and a.kind = 'reply'
                and a.root = asked.subject and a.last_event_id = asked.id and a.until_seq is null
                and (select l.p from ledger.ask_labels l
                  where l.org_id = a.org_id and l.event_id = e.id and l.subject_ask_id = a.id
                    and l.question = 'answers'
                  order by l.seq desc limit 1) >= ${ASKS_THRESHOLD}
            )
          ))
          and (e.occurred_at, e.seq) > (asked.occurred_at, asked.seq)
          and (e.occurred_at, e.seq) < (f.occurred_at, f.seq)
          and ${liveAt("ack", LATEST)} and ${effectiveEdge("ack", LATEST)}
          and ${visible(wholeOrg(orgId), LATEST)}
        order by e.occurred_at desc, e.seq desc limit 1
      ) prior on true
      left join lateral (
        select requested_move.id, requested_move.type, requested_move.body, requested_move.occurred_at, requested_move.seq, evidence.id as anchor, evidence.body as anchor_body
        from (
          select min(request.to_ref) as subject, min(request.seq) as linked_at
          from ledger.edges request
          where request.org_id = asked.org_id and request.from_ref = asked.id
            and request.rel = 'mentions' and request.basis = ${WORK_REQUEST}
            and request.tier = 'extracted'
            and ${liveAt("request", LATEST)} and ${effectiveEdge("request", LATEST)}
          having count(distinct request.to_ref) = 1
        ) target
        join lateral (
          select e.id, e.type, e.body, e.occurred_at, e.seq, e.source_id, e.org_id from ledger.events e
          where e.subject = target.subject and e.type = any(${textArray(workResolveTypes)})
            and (e.occurred_at, e.seq) > (prior.occurred_at, prior.seq)
            and (e.occurred_at, e.seq) < (f.occurred_at, f.seq)
            and ${visible(wholeOrg(orgId), LATEST)}
        ) requested_move on true
        left join lateral (
          select e.id, e.body from ledger.events e
          where e.subject = target.subject and e.source_id = requested_move.source_id
            and starts_with(e.type, 'linear.issue.')
            and ${visible(wholeOrg(orgId), sql`target.linked_at`)}
          order by e.seq limit 1
        ) evidence on starts_with(target.subject, 'linear:')
        where not starts_with(target.subject, 'linear:') or (
          evidence.id is not null and not exists (
            select 1 from ledger.events other
            where other.org_id = requested_move.org_id and other.subject = target.subject
              and other.source_id <> requested_move.source_id
          )
        )
      ) move on prior.seq is not null
      where f.org_id = ${orgId} and f.id = any(${textArray(ids)})
        and split_part(f.key_scope, ':', 4) <> ''
        and not exists (${channelReplyEdit(sql`f`, LATEST)})
        and not exists (${nativeThreadOf("f")})
        and not exists (${nativeThreadOf("asked")})
        and ${probe.visibleEvent(wholeOrg(orgId), LATEST, sql`f.id`)}
        and ${probe.visibleEvent(wholeOrg(orgId), LATEST, sql`asked.id`)}
      order by move.occurred_at desc, move.seq desc`
  );
  const candidates: Pick<typeof Nearby.Type, "event" | "previous" | "root">[] =
    [];
  for (const group of Map.groupBy(
    rows,
    ({ event, previous }) => `${event}:${previous}`
  ).values()) {
    const [first] = group;
    if (first && (await eligibleAfterAcknowledgement(run, orgId, group))) {
      const { event, previous, root } = first;
      candidates.push({ event, previous, root });
    }
  }
  return candidates;
};

export const slackAnswerCandidates = (
  tx: LedgerTx,
  run: Run,
  orgId: string,
  events: readonly CueEvent[],
  cursor: number
) =>
  candidatesOf(
    tx,
    run,
    orgId,
    events
      .filter((event) => event.sourceKind === "slack" && unaddressedPost(event))
      .map(({ id }) => id),
    cursor
  );

const decode = Schema.decodeUnknownSync(LinkAssertion);

export const linkChannelAnswer = async (
  tx: LedgerTx,
  run: Run,
  orgId: string,
  reply: string,
  ask: string,
  confidence: number
) => {
  const [only, extra] = await candidatesOf(tx, run, orgId, [reply]);
  if (only?.previous !== ask || extra !== undefined) {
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
