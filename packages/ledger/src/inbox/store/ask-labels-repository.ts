import { ASKS_THRESHOLD } from "@avazal/asks/ask-questions";
import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { CUSTOMER_UPDATE_QUESTIONS } from "../../asks/ask-plan";
import type { AskId } from "../../schema/ids";
import { Nullable } from "../../store/event-columns";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import type { WorkScope } from "../../store/work-repository";
import { judgedKey } from "../facts-of";
import type { Rating } from "../sensitivity";

const LabelRow = Schema.Struct({
  event_id: Schema.String,
  question: Schema.String,
  subject_ask_id: Nullable(Schema.String),
  p: Schema.Number,
});

export interface Labels {
  readonly hasPromise: (ask: AskId) => boolean;
  readonly judged: (ask: AskId) => ReadonlySet<string>;
  readonly rating: (event: string) => Rating;
  readonly request: (event: string) => boolean | undefined;
  readonly withdrawals: (ask: AskId) => readonly string[];
}

export const askLabels = (
  db: LedgerReader,
  scope: WorkScope,
  asks: readonly AskId[],
  askEvents: readonly string[]
) =>
  Effect.map(
    select(
      db,
      LabelRow,
      sql`select distinct on (l.event_id, l.question, l.subject_ask_id) l.event_id, l.question, l.subject_ask_id, l.p
        from ledger.ask_labels l
        where l.org_id = ${scope.orgId} and (
          (l.question = any(${textArray(["answers", "withdraws", ...CUSTOMER_UPDATE_QUESTIONS])})
            and l.subject_ask_id = any(${textArray(asks)})
            and (l.question = 'answers' or l.seq <= ${scope.asOfSeq}))
          or (l.question in ('requestsWork', 'important', 'aboutCode', 'blocking') and l.event_id = any(${textArray(askEvents)})))
        order by l.event_id, l.question, l.subject_ask_id, l.seq desc`
    ),
    (rows): Labels => {
      const judged = new Map<string, Set<string>>();
      const promises = new Set<string>();
      const withdrawals = new Map<string, string[]>();
      const onEvent = new Map<string, Record<string, number>>();
      for (const row of rows) {
        if (row.subject_ask_id === undefined) {
          onEvent.set(row.event_id, {
            ...onEvent.get(row.event_id),
            [row.question]: row.p,
          });
        } else if (row.p >= ASKS_THRESHOLD) {
          if (row.question === "promisesCustomerUpdate") {
            promises.add(row.subject_ask_id);
          }
          if (row.question === "withdraws") {
            const events = withdrawals.get(row.subject_ask_id) ?? [];
            events.push(row.event_id);
            withdrawals.set(row.subject_ask_id, events);
          }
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
        hasPromise: (ask) => promises.has(ask),
        withdrawals: (ask) => withdrawals.get(ask) ?? [],
        rating: (event) => {
          const { important, aboutCode, blocking } = onEvent.get(event) ?? {};
          return { important, aboutCode, blocking };
        },
      };
    }
  );
