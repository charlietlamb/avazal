import { expect, test } from "bun:test";
import { Effect } from "effect";
import type { LedgerEvent } from "../../src/event";
import { evaluateJevBackground } from "./background-evaluation";
import { makeJevMeter } from "./meter";
import { SCENARIO_JEV_MODEL } from "./pricing";

const epoch = "2026-06-30T11:00:00Z";
const eventAt = (seq: number, background = true): LedgerEvent => ({
  type: "slack.message.posted",
  subject: `slack:test/chan/${seq}`,
  actor: "slack:user:synthetic",
  person: { id: "per_synthetic", name: "Synthetic Member" },
  title: "Synthetic background",
  organizationId: "org_fixture_0",
  sourceId: background
    ? "src_00000000000000000000000000"
    : "src_scenario_slack",
  seq,
  id: `evt_${seq.toString(36).padStart(26, "0")}`,
  occurredAt: epoch,
  receivedAt: epoch,
  dedupeKey: `fixture-${seq}`,
  timeSource: "occurred",
});

test("judges sampled hot-org fixture rows as sources and meters only the background pass", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const meter = yield* makeJevMeter({ maxCalls: 2, maxUsd: 1 });
      const measured = {
        model: SCENARIO_JEV_MODEL,
        usage: { inputTokens: 200, outputTokens: 5 },
      };
      yield* meter.measure("previous-scenario", Effect.succeed(measured));
      const result = yield* evaluateJevBackground({
        fixtureEvents: 100_000,
        hotOrgRawEvents: 43_555,
        orgId: "org_fixture_0",
        search: ({ payload }) => {
          const firstSeq = payload.cursor ? Number(payload.cursor) : 4100;
          return Effect.succeed({
            items: Array.from({ length: 100 }, (_, i) =>
              eventAt(firstSeq - i, firstSeq - i !== 4100)
            ),
            nextCursor: String(firstSeq - 100),
          });
        },
        meter,
        link: ({ orgId, events, context, members, mode }) =>
          Effect.gen(function* () {
            expect(orgId).toBe("org_fixture_0");
            expect(mode).toBe("jev");
            expect(events).toHaveLength(128);
            expect(context).toHaveLength(3968);
            expect(members).toEqual([
              {
                actorKeys: ["slack:user:synthetic"],
                displayName: "Synthetic Member",
                personId: "per_synthetic",
                verifiedEmails: [],
              },
            ]);
            const rows = [...events, ...context];
            expect(new Set(rows.map(({ seq }) => seq)).size).toBe(4096);
            expect(
              rows.every(
                (row) => row.organizationId === orgId && row.seq !== 4100
              )
            ).toBe(true);
            yield* meter.measureReplay(
              "link",
              { key: "background-prompt", questions: 2 },
              Effect.succeed(measured)
            );
            return { assertions: [], groups: 4 };
          }),
      });
      expect(result).toMatchObject({
        fixtureEvents: 100_000,
        hotOrgRawEvents: 43_555,
        contextEvents: 3968,
        candidateGroups: 4,
        sample: {
          rawEvents: 128,
          calls: 1,
          candidates: 2,
          failedCalls: 0,
          unmeteredCalls: 0,
          inputTokens: 200,
          outputTokens: 5,
          replayHits: 0,
        },
      });
    })
  ));
