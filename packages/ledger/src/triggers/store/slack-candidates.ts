import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { openBody } from "../../store/event-body";
import { Instant } from "../../store/event-columns";
import type { LedgerReader } from "../../store/ledger-db";
import { select } from "../../store/store-call";
import { type Audience, visible } from "../../store/visible";
import { type Candidate, MAX_FACT_TEXT } from "../decide";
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
  restricted: Schema.optional(Schema.Boolean),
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

const recordedForMember = (personId: string) =>
  sql`exists (
    select 1 from ledger.source_targets t
    join ledger.slack_installs i on i.org_id = t.org_id and i.source_id = t.source_id
      and i.disabled_at is null
    join ledger.slack_channels c on c.org_id = t.org_id and c.source_id = t.source_id
      and c.channel_id = t.target and c.pause_reason is null
    join ledger.slack_memberships m on m.org_id = t.org_id and m.source_id = t.source_id
      and m.channel_id = t.target
    join ledger.slack_connections k on k.org_id = m.org_id and k.source_id = m.source_id
      and k.slack_user_id = m.slack_user_id
    where t.org_id = e.org_id and t.source_id = e.source_id
      and e.key_scope = 'ledger:' || t.org_id || ':' || t.source_id || ':' || t.target
      and t.state = 'recording' and k.person_id = ${personId} and not k.bot and k.token is not null
  )`;

export const slackCandidates = (
  db: LedgerReader,
  audience: Audience,
  { after, upTo, since, eventId, slackMember }: Window,
  type: string
) =>
  Effect.gen(function* () {
    const pinned = eventId === undefined ? sql`` : sql` and e.id = ${eventId}`;
    const memberScope =
      slackMember === undefined
        ? sql``
        : sql` and ${recordedForMember(slackMember)}`;
    const rows = yield* select(
      db,
      MessageRow,
      sql`select e.id, e.source_id, e.occurred_at, e.body from ledger.events e
        join ledger.sources s on s.org_id = e.org_id and s.id = e.source_id
        where s.kind = 'slack' and e.type = ${type} and e.seq > ${after}
          and e.occurred_at >= ${since} and ${visible(audience, upTo)}
          and ${liveCandidate(upTo)}${pinned}${memberScope}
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
                  restricted: data.restricted,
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
                  .slice(0, MAX_FACT_TEXT),
              },
            })
          );
        })
      )
    );
    return found.flatMap(Option.toArray);
  });
