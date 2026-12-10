import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import type { LedgerDb } from "../../store/ledger-db";
import { selectOne } from "../../store/store-call";
import { effectiveEdge, visible, wholeOrg } from "../../store/visible";
import { CHANNEL_ANSWER, type ChannelOption } from "../judge/channel-answer";
import type { AskJob } from "./ask-jobs-repository";
import { channelAsks } from "./channel-asks";
import { cueRowsById, type OpenedCue, openCues } from "./cue-events";

export interface Judging {
  readonly askText: Option.Option<string>;
  readonly channel: readonly ChannelOption[];
  readonly cue: OpenedCue;
  readonly recipientEngaged?: boolean;
}

const LATEST = Number.MAX_SAFE_INTEGER;
const Engagement = Schema.Struct({ sent: Schema.Boolean });

const recipientEngaged = (db: LedgerDb, orgId: string, eventId: string) =>
  selectOne(
    db,
    Engagement,
    sql`select exists (
      select 1
      from ledger.events incoming
      join ledger.edges thread on thread.org_id = incoming.org_id and thread.event_id = incoming.id
      join lateral (
        select root.id from ledger.events root
        where root.org_id = thread.org_id and root.subject = thread.to_ref
        union all
        select reply.event_id from ledger.edges reply
        where reply.org_id = thread.org_id and reply.to_ref = thread.to_ref
          and reply.rel = 'replies_to' and reply.origin = 'envelope' and reply.until_seq is null
          and ${effectiveEdge("reply", LATEST)}
      ) candidate on true
      join ledger.events e on e.org_id = incoming.org_id and e.id = candidate.id
      where incoming.org_id = ${orgId} and incoming.id = ${eventId}
        and thread.rel = 'replies_to' and thread.origin = 'envelope' and thread.until_seq is null
        and ${effectiveEdge("thread", LATEST)}
        and e.source_id = incoming.source_id and e.type = 'gmail.message.sent'
        and e.occurred_at < incoming.occurred_at
        and ${visible(wholeOrg(orgId), LATEST)}
    ) as sent`
  ).pipe(Effect.map(Option.exists((row) => row.sent)));

const channelOptions = (db: LedgerDb, orgId: string, { event }: OpenedCue) =>
  Effect.gen(function* () {
    const asks = (yield* channelAsks(db, orgId, [event])).get(event.id) ?? [];
    const texts = new Map(
      (yield* openCues(
        orgId,
        yield* cueRowsById(
          db,
          orgId,
          asks.map(({ lastEventId }) => lastEventId)
        )
      )).map(({ event: asked }) => [asked.id, asked.text])
    );
    return asks.flatMap((ask): ChannelOption[] => {
      const text = texts.get(ask.lastEventId);
      return text ? [{ ask, text }] : [];
    });
  });

export const judging = (db: LedgerDb, job: AskJob) =>
  Effect.gen(function* () {
    const ids = [
      job.eventId,
      ...(job.subjectEventId ? [job.subjectEventId] : []),
    ];
    const cues = yield* openCues(
      job.orgId,
      yield* cueRowsById(db, job.orgId, ids)
    );
    const textOf = (id: string | null) =>
      Option.fromNullable(
        cues.find(({ event }) => event.id === id)?.event.text
      );
    const cue = cues.find(({ event }) => event.id === job.eventId);
    if (cue === undefined) {
      return Option.none<Judging>();
    }
    const { event } = cue;
    return Option.some<Judging>({
      cue,
      askText: textOf(job.subjectEventId),
      channel: job.questions?.includes(CHANNEL_ANSWER)
        ? yield* channelOptions(db, job.orgId, cue)
        : [],
      ...(event.type === "gmail.message.received" &&
      job.questions?.includes("asksAction") &&
      typeof event.data.addressee === "string"
        ? { recipientEngaged: yield* recipientEngaged(db, job.orgId, event.id) }
        : {}),
    });
  });
