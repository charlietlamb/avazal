import { gzipSync } from "node:zlib";
import { percentile } from "@avazal/testing/percentile";
import { Effect } from "effect";
import type pg from "pg";
import type { Transport } from "./ledger-transport";
import { type Probed, probeQueries } from "./query-probe";

const WARMUPS = 5;
const PROBES = 5;

export const call = (send: Transport, body: object) =>
  Effect.flatMap(send("/v1/events.search", body), (sent) =>
    sent.status === 200
      ? Effect.succeed({ ...sent, json: JSON.parse(sent.text) })
      : Effect.dieMessage(`events.search ${sent.status}: ${sent.text}`)
  );

export const cursorsOf = (
  send: Transport,
  body: { readonly cursor?: string; readonly [field: string]: unknown },
  pages: number
) =>
  Effect.gen(function* () {
    const cursors = [body.cursor];
    const items: unknown[] = [];
    for (let page = 0; page < pages; page += 1) {
      const { json } = yield* call(send, { ...body, cursor: cursors.at(-1) });
      items.push(...json.items);
      if (!json.nextCursor) {
        break;
      }
      cursors.push(json.nextCursor);
    }
    return { cursors, items };
  });

const explain = (pool: pg.Pool, query: Probed) =>
  Effect.promise(async () => {
    const { rows } = await pool.query(
      `explain (analyze, buffers, format text) ${query.text}`,
      [...query.values]
    );
    return rows.map((row) => row["QUERY PLAN"]).join("\n");
  });

const fewestQueries = (send: Transport, body: object) =>
  Effect.map(
    Effect.forEach(Array.from({ length: PROBES }), () =>
      Effect.promise(() =>
        probeQueries(() => Effect.runPromise(call(send, body)))
      )
    ),
    (probes) =>
      probes.reduce((min, probe) =>
        probe.queries.length < min.queries.length ? probe : min
      ).queries
  );

export const measure = (
  send: Transport,
  pool: pg.Pool,
  runs: number,
  name: string,
  body: object
) =>
  Effect.gen(function* () {
    yield* Effect.forEach(Array.from({ length: WARMUPS }), () =>
      call(send, body)
    );
    const timings: number[] = [];
    let text = "";
    for (let run = 0; run < runs; run += 1) {
      const sent = yield* call(send, body);
      timings.push(sent.ms);
      text = sent.text;
    }
    const queries = yield* fewestQueries(send, body);
    const slowest = queries.reduce((max, query) =>
      query.ms > max.ms ? query : max
    );
    return {
      name,
      p50: percentile(timings, 0.5),
      p95: percentile(timings, 0.95),
      bytes: Buffer.byteLength(text),
      gzipBytes: gzipSync(text).length,
      items: JSON.parse(text).items.length,
      queries: queries.length,
      queryMs: queries.map((query) => Math.round(query.ms * 10) / 10),
      queryHeads: queries.map((query) =>
        query.text.replace(/\s+/g, " ").slice(0, 140)
      ),
      plan: yield* explain(pool, slowest),
    };
  });
