import { ASKS_THRESHOLD } from "@avazal/asks/ask-questions";
import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import type { AskId } from "../../schema/ids";
import { Nullable } from "../../store/event-columns";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { judgedKey } from "../facts-of";

const LabelRow = Schema.Struct({
  event_id: Schema.String,
  question: Schema.String,
  subject_ask_id: Nullable(Schema.String),
  holds: Schema.Boolean,
});

export interface Labels {
  readonly judged: (ask: AskId) => ReadonlySet<string>;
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
      sql`select distinct on (l.event_id, l.question, l.subject_ask_id) l.event_id, l.question, l.subject_ask_id, l.p >= ${ASKS_THRESHOLD} as holds
        from ledger.ask_labels l
        where l.org_id = ${orgId} and (
          (l.question in ('answers', 'withdraws') and l.subject_ask_id = any(${textArray(asks)}))
          or (l.question = 'requestsWork' and l.event_id = any(${textArray(askEvents)})))
        order by l.event_id, l.question, l.subject_ask_id, l.seq desc`
    ),
    (rows): Labels => {
      const judged = new Map<string, Set<string>>();
      const request = new Map<string, boolean>();
      for (const row of rows) {
        if (row.question === "requestsWork") {
          request.set(row.event_id, row.holds);
        } else if (row.holds && row.subject_ask_id !== undefined) {
          const keys = judged.get(row.subject_ask_id) ?? new Set();
          judged.set(
            row.subject_ask_id,
            keys.add(judgedKey(row.event_id, row.question))
          );
        }
      }
      return {
        judged: (ask) => judged.get(ask) ?? new Set(),
        request: (event) => request.get(event),
      };
    }
  );
