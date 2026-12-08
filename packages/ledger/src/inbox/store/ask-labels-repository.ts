import { ASKS_THRESHOLD } from "@avazal/asks/ask-questions";
import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import type { AskId } from "../../schema/ids";
import { Nullable } from "../../store/event-columns";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { judgedKey } from "../facts-of";
import type { Rating } from "../sensitivity";

const LabelRow = Schema.Struct({
  event_id: Schema.String,
  question: Schema.String,
  subject_ask_id: Nullable(Schema.String),
  p: Schema.Number,
});

export interface Labels {
  readonly judged: (ask: AskId) => ReadonlySet<string>;
  readonly rating: (event: string) => Rating;
  readonly request: (event: string) => boolean | undefined;
}

export const askLabels = (
  db: LedgerReader,
  orgId: string,
  asks: readonly AskId[],
  askEvents: readonly string[]
) =>
  Effect.map(
    select(
      db,
      LabelRow,
      sql`select distinct on (l.event_id, l.question, l.subject_ask_id) l.event_id, l.question, l.subject_ask_id, l.p
        from ledger.ask_labels l
        where l.org_id = ${orgId} and (
          (l.question in ('answers', 'withdraws') and l.subject_ask_id = any(${textArray(asks)}))
          or (l.question in ('requestsWork', 'important', 'aboutCode') and l.event_id = any(${textArray(askEvents)})))
        order by l.event_id, l.question, l.subject_ask_id, l.seq desc`
    ),
    (rows): Labels => {
      const judged = new Map<string, Set<string>>();
      const onEvent = new Map<string, Record<string, number>>();
      for (const row of rows) {
        if (row.subject_ask_id === undefined) {
          onEvent.set(row.event_id, {
            ...onEvent.get(row.event_id),
            [row.question]: row.p,
          });
        } else if (row.p >= ASKS_THRESHOLD) {
          const keys = judged.get(row.subject_ask_id) ?? new Set();
          judged.set(
            row.subject_ask_id,
            keys.add(judgedKey(row.event_id, row.question))
          );
        }
      }
      const request = (event: string) => {
        const p = onEvent.get(event)?.requestsWork;
        return p === undefined ? undefined : p >= ASKS_THRESHOLD;
      };
      return {
        judged: (ask) => judged.get(ask) ?? new Set(),
        request,
        rating: (event) => {
          const { important, aboutCode } = onEvent.get(event) ?? {};
          return { important, aboutCode };
        },
      };
    }
  );
