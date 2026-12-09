import { expect } from "bun:test";
import { TOKEN_BUDGET, tokensOf } from "@avazal/ledger/api/budget";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { seqWrite } from "@avazal/ledger/store/watermark";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Array as Arr, Effect } from "effect";
import { makeTransport, type Transport } from "../bench/ledger-transport";
import { serveLedger } from "../bench/serve";
import { seedBenchOrg } from "./support/bench-org";
import { Harness } from "./support/harness";
import { appendEvents } from "./support/ledger-calls";

const SCALE = { events: 200, people: 10, asks: 10 };
const HUGE_WORK_MEMBERS = 2169;
const APPEND_BATCH = 100;
const BOUNDED_MS = 5000;
const WORK = "wrk_3m86gqr4iprv69040wrdx7rlik";
const LONE_SURROGATE_ESCAPE = /\\ud[89a-f]/i;
const UNICODE = "決定🚀é👩‍💻";
const MAX_EVENT_TEXT = 65_536;

const note = (subject: string, text: string) => ({
  type: "note.created",
  subject,
  title: `${UNICODE} ${subject}`,
  actor: "generic:user:u0",
  data: {},
  refs: [],
  text,
  occurredAt: new Date().toISOString(),
});

const viaHttp = (send: Transport, args: object) =>
  Effect.map(send("/v1/entities.get", args), ({ ms, status, text }) => ({
    ms,
    status,
    payload: text,
  }));

const viaMcp = (send: Transport, args: object) =>
  Effect.map(
    send(
      "/mcp",
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "entities_get", arguments: args },
      },
      { headers: { accept: "application/json, text/event-stream" } }
    ),
    ({ ms, status, text }) => {
      const result = JSON.parse(text).result;
      return {
        ms,
        status: result?.isError === false ? status : 500,
        payload: String(result?.content?.[0]?.text),
      };
    }
  );

it.live(Harness, 300_000)("entities_get on an oversized entity", (it) => {
  it.effect(
    "fits the budget over HTTP and MCP when the entity alone is too big",
    () =>
      Effect.gen(function* () {
        const { session, key } = yield* seedBenchOrg(SCALE);
        const send = makeTransport(yield* serveLedger, { key });
        const subjects = Array.from(
          { length: HUGE_WORK_MEMBERS },
          (_, index) => `note:huge-${index}`
        );
        yield* Effect.forEach(
          Arr.chunksOf(subjects, APPEND_BATCH),
          (batch) =>
            appendEvents(
              session,
              batch.map((subject) => note(subject, subject))
            ),
          { discard: true }
        );
        const huge = yield* appendEvents(session, [
          note(
            "note:huge-text",
            UNICODE.repeat(Math.floor(MAX_EVENT_TEXT / UNICODE.length))
          ),
        ]);
        yield* Effect.flatMap(LedgerDatabase, (db) =>
          Effect.promise(() =>
            seqWrite(db, session.orgId, async (tx) => {
              const { rows } = await tx.execute(
                sql`select nextval('ledger.seq')::int as seq`
              );
              const seq = Number(rows[0]?.seq);
              await tx.execute(
                sql`insert into ledger.work_items (org_id, id, state, anchor, opened_at, last_at, seq)
                  values (${session.orgId}, ${WORK}, 'closed', ${subjects[0]}, now(), now(), ${seq})`
              );
              await tx.execute(
                sql`insert into ledger.work_members (org_id, subject, work_id, kind, seq)
                  select ${session.orgId}, s, ${WORK}, 'part_of', ${seq}
                  from unnest(${`{${subjects.join(",")}}`}::text[]) s`
              );
              return { seq, result: undefined };
            })
          )
        );

        const refs = [
          { kind: "work", id: WORK },
          { kind: "event", id: huge },
        ];
        for (const ref of refs) {
          for (const call of [viaHttp, viaMcp]) {
            const { ms, status, payload } = yield* call(send, {
              ref,
              format: "detailed",
            });
            expect(status).toBe(200);
            expect(ms).toBeLessThan(BOUNDED_MS);
            expect(payload.isWellFormed()).toBe(true);
            expect(payload).not.toMatch(LONE_SURROGATE_ESCAPE);
            const view = JSON.parse(payload);
            expect(tokensOf(view)).toBeLessThanOrEqual(TOKEN_BUDGET);
            expect(view.entity.ref).toEqual(ref);
          }
        }
      }).pipe(Effect.scoped)
  );
});
