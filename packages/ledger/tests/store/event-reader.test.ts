import { expect, test } from "bun:test";
import { CryptoMemoryLive } from "@avazal/crypto/layers";
import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { Effect } from "effect";
import { sealBody } from "../../src/store/event-body";
import type { EventRow } from "../../src/store/event-columns";
import { openEvents } from "../../src/store/event-reader";

const ORG = "org_reader";
const ROWS = 1000;
const at = new Date("2026-12-01T00:00:00Z");

const rowOf = (index: number) => {
  const id = `evt_${String(index).padStart(26, "0")}`;
  return Effect.map(
    sealBody(ledgerScope(ORG, "src_reader"), ORG, id, {
      title: `event ${index}`,
      text: "words ".repeat(200),
    }),
    (body): EventRow => ({
      id,
      seq: index + 1,
      org_id: ORG,
      source_id: "src_reader",
      logical_id: id,
      type: "note.posted",
      subject: `note:${index}`,
      occurred_at: at,
      occurred_micros: 0,
      received_at: at,
      time_source: "occurred",
      body,
      refs: [],
    })
  );
};

test("opening many events lets the event loop run between chunks", async () => {
  const { opened, turns } = await Effect.runPromise(
    Effect.gen(function* () {
      const rows = yield* Effect.forEach(
        Array.from({ length: ROWS }, (_, index) => index),
        rowOf
      );
      let turns = 0;
      let running = true;
      const spin = () => {
        if (running) {
          turns += 1;
          setImmediate(spin);
        }
      };
      setImmediate(spin);
      const opened = yield* openEvents(rows, "concise");
      running = false;
      return { opened: opened.length, turns };
    }).pipe(Effect.provide(CryptoMemoryLive))
  );
  expect(opened).toBe(ROWS);
  expect(turns).toBeGreaterThanOrEqual(5);
});
