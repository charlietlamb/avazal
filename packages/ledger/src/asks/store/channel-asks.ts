import { sql } from "drizzle-orm";
import { Clock, Effect, Option, Schema } from "effect";
import { itemOf } from "../../inbox/item-of";
import { askFacts } from "../../inbox/store/ask-facts-repository";
import { chainAsks } from "../../inbox/store/viewer-asks-repository";
import { isAgentEvent } from "../../schema/agent-actor";
import { AskId } from "../../schema/ids";
import { Instant } from "../../store/event-columns";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import {
  channelReplyEdit,
  liveAt,
  nativeReply,
  probe,
  wholeOrg,
} from "../../store/visible";
import { ASK_WINDOW_MS } from "../ask-window";
import type { CueEvent } from "../cues/addressees";

const LATEST = Number.MAX_SAFE_INTEGER;
const MAX_CANDIDATES = 8;

const Role = Schema.Literal("addressee", "asker", "teammate");

const Candidate = Schema.Struct({
  post: Schema.String,
  id: AskId,
  root: Schema.String,
  lastEventId: Schema.String,
  lastAskedAt: Instant,
  role: Role,
});

export type ChannelAsk = Omit<typeof Candidate.Type, "post">;

const unaddressedPost = (event: CueEvent) =>
  event.sourceKind === "slack" &&
  event.type === "slack.message.posted" &&
  event.actor !== undefined &&
  !isAgentEvent(event) &&
  typeof event.data.channel === "string" &&
  event.data.parent === undefined &&
  Boolean(event.text) &&
  (event.data.mentions === undefined ||
    (Array.isArray(event.data.mentions) && event.data.mentions.length === 0));

const inThread = sql`exists (
  select 1 from ledger.events t
  where t.org_id = a.org_id and t.actor = f.actor and t.occurred_at < f.occurred_at
    and (t.subject = a.root or t.id in (
      select r.from_ref from ledger.edges r
      where r.org_id = a.org_id and r.rel = 'replies_to' and r.to_ref = a.root
        and ${nativeReply("r")} and ${liveAt("r", LATEST)})))`;

const candidates = (
  db: LedgerReader,
  orgId: string,
  posts: readonly string[],
  since: Date
) =>
  select(
    db,
    Candidate,
    sql`select f.id as post, a.id, a.root, a.last_event_id as "lastEventId", a.last_asked_at as "lastAskedAt",
        case when a.addressee = f.actor then 'addressee' when a.asker = f.actor then 'asker' else 'teammate' end as role
      from ledger.events f
      join ledger.asks a on a.org_id = f.org_id and a.kind = 'reply' and a.until_seq is null
        and a.addressee <> a.asker and a.root <> f.subject
        and a.last_asked_at < f.occurred_at and a.last_asked_at >= ${since}
      join ledger.events asked on asked.org_id = a.org_id and asked.id = a.last_event_id
        and asked.source_id = f.source_id and asked.key_scope = f.key_scope
        and asked.type = 'slack.message.posted'
      where f.org_id = ${orgId} and f.id = any(${textArray(posts)})
        and split_part(f.key_scope, ':', 4) <> ''
        and (a.addressee = f.actor or a.asker = f.actor or ${inThread})
        and not exists (${channelReplyEdit(sql`f`, LATEST)})
        and not exists (select 1 from ledger.edges r
          where r.org_id = f.org_id and r.from_ref = f.id and r.rel = 'replies_to'
            and ${nativeReply("r")} and ${liveAt("r", LATEST)})
        and ${probe.visibleEvent(wholeOrg(orgId), LATEST, sql`f.id`)}
        and ${probe.visibleEvent(wholeOrg(orgId), LATEST, sql`asked.id`)}
      order by a.last_asked_at desc, a.id`
  );

const needingReply = (db: LedgerReader, orgId: string, roots: string[]) =>
  Effect.gen(function* () {
    const scope = { ...wholeOrg(orgId), asOfSeq: LATEST };
    const now = yield* Clock.currentTimeMillis;
    const facts = yield* askFacts(
      db,
      scope,
      yield* chainAsks(db, scope, roots, roots.length * MAX_CANDIDATES)
    );
    return new Set(
      facts.flatMap((fact) =>
        Option.exists(
          itemOf(fact, undefined, now),
          (item) => item.stage === "needsYou"
        )
          ? [fact.ask.id]
          : []
      )
    );
  });

export const channelAsks = (
  db: LedgerReader,
  orgId: string,
  events: readonly CueEvent[]
) =>
  Effect.gen(function* () {
    const posts = events.filter(unaddressedPost).map(({ id }) => id);
    if (posts.length === 0) {
      return new Map<string, readonly ChannelAsk[]>();
    }
    const now = yield* Clock.currentTimeMillis;
    const found = yield* candidates(
      db,
      orgId,
      posts,
      new Date(now - ASK_WINDOW_MS)
    );
    const open =
      found.length === 0
        ? new Set<string>()
        : yield* needingReply(db, orgId, [
            ...new Set(found.map(({ root }) => root)),
          ]);
    const byPost = new Map<string, ChannelAsk[]>();
    for (const { post, ...ask } of found) {
      const asks = byPost.get(post) ?? [];
      if (open.has(ask.id) && asks.length < MAX_CANDIDATES) {
        byPost.set(post, [...asks, ask]);
      }
    }
    return byPost as ReadonlyMap<string, readonly ChannelAsk[]>;
  });
