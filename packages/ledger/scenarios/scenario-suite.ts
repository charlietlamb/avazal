import { randomUUID } from "node:crypto";
import { Clock, Config, Effect } from "effect";
import type { Scenario } from "./corpus/scenario";
import { evaluateJevBackground } from "./jev/background-evaluation";
import type { makeJevMeter } from "./jev/meter";
import { observeJevMeter, projectJevCost } from "./jev/projection";
import type { LinkerInput, LinkerResult, Mode } from "./linker/linker-contract";
import { makeScenarioHttp } from "./scenario-http";
import { makeScenarioIngest } from "./scenario-ingest";
import { fixtureCounts, setupScenarioLedger } from "./scenario-ledger";
import { runScenario } from "./scenario-run";

interface Suite {
  readonly link: (input: LinkerInput) => Effect.Effect<LinkerResult, unknown>;
  readonly linker: string;
  readonly meter: Effect.Effect.Success<ReturnType<typeof makeJevMeter>>;
  readonly modes: readonly Mode[];
}

export const runSuite = (suite: Suite, selected: readonly Scenario[]) =>
  Effect.gen(function* () {
    const orgId = yield* Config.string("LEDGER_ORG_ID");
    const noiseEvents = yield* Config.integer("LEDGER_EVENTS");
    const resultsPath = yield* Config.string("LEDGER_SCENARIO_RESULTS");
    const counts = yield* fixtureCounts(orgId);
    if (
      (noiseEvents !== 100_000 && noiseEvents !== 1_000_000) ||
      counts.total !== noiseEvents ||
      counts.seed !== noiseEvents ||
      counts.org === 0
    ) {
      return yield* Effect.fail(
        new Error(
          "Use a fresh, dedicated 100k or 1M synthetic fixture with no previous scenario deliveries"
        )
      );
    }
    yield* setupScenarioLedger;
    const http = yield* makeScenarioHttp;
    const ingest = yield* makeScenarioIngest(http);
    const { items } = yield* http.operations.search({
      payload: {
        to: "2026-06-30T23:59:59.999Z",
        limit: 100,
        format: "detailed",
      },
    });
    const context = items.toSorted((a, b) => a.seq - b.seq);
    const before = yield* suite.meter.snapshot;
    const startedAt = yield* Clock.currentTimeMillis;
    const run = randomUUID();
    const results = yield* Effect.forEach(selected, (scenario) =>
      runScenario(
        {
          run,
          orgId,
          modes: suite.modes,
          context,
          http,
          ingest,
          link: suite.link,
        },
        scenario
      ).pipe(Effect.tap(() => Effect.logInfo(`Completed ${scenario.id}`)))
    );
    const elapsedMs = (yield* Clock.currentTimeMillis) - startedAt;
    const metering = yield* suite.meter.snapshot;
    const scenarioEvents = results
      .flatMap(({ steps }) => steps)
      .filter(
        ({ kind, value }) =>
          kind === "deliver" &&
          "delivery" in value &&
          value.delivery?.status === "created"
      ).length;
    const linkerCalls = results
      .flatMap(({ steps }) => steps)
      .flatMap(({ kind, value }) =>
        kind === "deliver" && "modes" in value && value.modes
          ? value.modes.flatMap((mode) =>
              mode.mode === "jev" ? (mode.value.linkResult?.calls ?? []) : []
            )
          : []
      );
    const sample = {
      ...observeJevMeter(before, metering),
      failedCalls: linkerCalls.filter(({ failure }) => failure).length,
      volume: { scenarioEvents, noiseEvents },
    };
    const background = suite.modes.includes("jev")
      ? yield* evaluateJevBackground({
          fixtureEvents: noiseEvents,
          hotOrgRawEvents: counts.org,
          orgId,
          search: http.operations.search,
          link: suite.link,
          meter: suite.meter,
        })
      : null;
    const campaign = yield* suite.meter.snapshot;
    const raw = counts.org + scenarioEvents;
    const scenarioLike = (eventCount: number) =>
      projectJevCost(sample, { noiseEvents: 0, scenarioEvents: eventCount });
    const fixtureMix = (eventCount: number) =>
      projectJevCost(
        sample,
        {
          noiseEvents: (eventCount * counts.org) / raw,
          scenarioEvents: (eventCount * scenarioEvents) / raw,
        },
        background?.sample
      );
    const costs = background
      ? {
          perThousandScenarioLike: scenarioLike(1000),
          perThousandHotOrgRaw: fixtureMix(1000),
          monthly: [5000, 50_000, 500_000].map((daily) => ({
            daily,
            scenarioLike: scenarioLike(daily * 30),
            hotOrgFixtureMix: fixtureMix(daily * 30),
          })),
        }
      : null;
    yield* Effect.tryPromise(() =>
      Bun.write(
        resultsPath,
        `${JSON.stringify({
          run,
          orgId,
          noiseEvents,
          hotOrgNoiseEvents: counts.org,
          scenarioEvents,
          candidateContext: context.length,
          linker: suite.linker,
          modes: suite.modes,
          elapsedMs,
          metering: {
            ...sample,
            attempts: metering.attempts.slice(before.attempts.length),
            costUsd: metering.costUsd - before.costUsd,
            campaignCalls: campaign.calls,
            campaignReservedUsd: campaign.reservedUsd,
            linkerCalls: linkerCalls.length,
            linkerInputTokens: linkerCalls.reduce(
              (total, { inputTokens }) => total + inputTokens,
              0
            ),
            linkerOutputTokens: linkerCalls.reduce(
              (total, { outputTokens }) => total + outputTokens,
              0
            ),
          },
          background,
          costs,
          results,
        })}\n`
      )
    );
  });
