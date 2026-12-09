import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { openBody } from "../../store/event-body";
import { Instant } from "../../store/event-columns";
import type { LedgerReader } from "../../store/ledger-db";
import { select } from "../../store/store-call";
import { type Audience, visible } from "../../store/visible";
import type { Candidate } from "../decide";
import type { Window } from "./candidates";
import { liveCandidate } from "./live-candidate";

const MessageRow = Schema.Struct({
  id: Schema.String,
  source_id: Schema.String,
  occurred_at: Instant,
  body: Schema.Uint8ArrayFromSelf,
});

const MessageData = Schema.Struct({
  channel: Schema.String,
  channelName: Schema.optional(Schema.String),
  actorName: Schema.optional(Schema.String),
  parent: Schema.optional(Schema.String),
  attachments: Schema.optionalWith(
    Schema.Array(
      Schema.Struct({
        title: Schema.optional(Schema.String),
        text: Schema.optional(Schema.String),
      })
    ),
    { default: () => [] }
  ),
});

const decodeMessage = Schema.decodeUnknownOption(MessageData);

export const slackCandidates = (
  db: LedgerReader,
  audience: Audience,
  { after, upTo, since, eventId }: Window,
  type: string
) =>
  Effect.gen(function* () {
    const pinned = eventId === undefined ? sql`` : sql` and e.id = ${eventId}`;
    const rows = yield* select(
      db,
      MessageRow,
      sql`select e.id, e.source_id, e.occurred_at, e.body from ledger.events e
        join ledger.sources s on s.org_id = e.org_id and s.id = e.source_id
        where s.kind = 'slack' and e.type = ${type} and e.seq > ${after}
          and e.occurred_at >= ${since} and ${visible(audience, upTo)}
          and ${liveCandidate(upTo)}${pinned}
        order by e.seq`
    );
    const found = yield* Effect.forEach(rows, (row) =>
      Effect.map(openBody(audience.orgId, row.id, row.body), (opened) =>
        Option.flatMap(opened, (body) => {
          const message = body.slackTriggerMessage;
          if (message === undefined) {
            return Option.none();
          }
          return Option.map(
            decodeMessage(body.data),
            (data): Candidate => ({
              eventId: row.id,
              workId: row.id,
              facts: {
                type,
                occurredAt: row.occurred_at,
                tickets: [],
                slack: {
                  channelId: data.channel,
                  reply: data.parent !== undefined,
                  bot: message.bot,
                  sourceId: row.source_id,
                  channelName: data.channelName,
                  authorName: message.bot ? undefined : data.actorName,
                  messageText: body.text?.trim() || message.blockText,
                },
                title: body.title,
                ...(body.url === undefined ? {} : { url: body.url }),
                text: [
                  ...new Set(
                    [
                      body.text,
                      message.blockText,
                      ...data.attachments.flatMap(({ title, text }) => [
                        title,
                        text,
                      ]),
                    ].filter(Boolean)
                  ),
                ]
                  .join("\n")
                  .slice(0, 8000),
              },
            })
          );
        })
      )
    );
    return found.flatMap(Option.toArray);
  });
