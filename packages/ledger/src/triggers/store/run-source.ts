import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import type { PersonId } from "../../schema/ids";
import { openBody } from "../../store/event-body";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { type Audience, audienceOf, visible } from "../../store/visible";
import { readWatermark } from "../../store/watermark";
import { eventFor } from "../catalogue";
import { slackSourceUrl } from "../slack-source-url";
import { runView } from "../trigger-views";
import { chainRefs } from "./chain-refs";
import type { RunRow } from "./runs-repository";

const SourceRow = Schema.Struct({
  id: Schema.String,
  body: Schema.Uint8ArrayFromSelf,
});

const runSourceUrls = (
  db: LedgerReader,
  audience: Audience,
  ids: readonly string[]
) =>
  Effect.gen(function* () {
    const links = new Map<string, string>();
    if (ids.length === 0) {
      return links;
    }
    const upTo = yield* readWatermark(db, audience.orgId);
    const rows = yield* select(
      db,
      SourceRow,
      sql`select e.id, e.body from ledger.events e
        where e.id = any(${textArray(ids)}) and ${visible(audience, upTo)}`
    );
    yield* Effect.forEach(rows, ({ id, body }) =>
      Effect.map(openBody(audience.orgId, id, body), (opened) => {
        const event = Option.getOrUndefined(opened);
        const channel = event?.data?.channel;
        const url =
          typeof channel === "string"
            ? slackSourceUrl(event?.url, channel)
            : undefined;
        if (url !== undefined) {
          links.set(id, url);
        }
      })
    );
    return links;
  });

export const runsWithSources = (
  db: LedgerReader,
  orgId: string,
  owner: PersonId,
  rows: readonly RunRow[],
  labels: ReadonlyMap<string, string>
) =>
  Effect.gen(function* () {
    const chains = yield* chainRefs(
      db,
      orgId,
      owner,
      rows.flatMap(({ chain_id }) => chain_id ?? [])
    );
    const sourceUrls = yield* runSourceUrls(
      db,
      audienceOf({ orgId, person: owner }),
      rows.flatMap(({ chain_id, event_id }) =>
        chain_id === undefined ? [event_id] : []
      )
    );
    return rows.flatMap((row) => {
      const channel = labels.get(row.destination);
      if (row.chain_id !== undefined) {
        const chain = chains.get(row.chain_id);
        return chain === undefined ? [] : [runView(row, { chain }, channel)];
      }
      const eventLabel = eventFor(row.cause)?.label;
      const sourceUrl = sourceUrls.get(row.event_id);
      return [
        runView(
          row,
          {
            chain: null,
            ...(eventLabel === undefined ? {} : { eventLabel }),
            ...(sourceUrl === undefined ? {} : { sourceUrl }),
          },
          channel
        ),
      ];
    });
  });
