import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Duration, Effect, Option, Schedule } from "effect";
import { Eve } from "../src/agent/eve";
import { AGENT_DEADLINES } from "../src/agent/eve-watch";
import { Harness } from "./support/harness";
import { serveLedger, useAgent } from "./support/slack-agent";
import { CANCELLED_ROUTE, SPIN_RUN } from "./support/spinning-eve";

useAgent(`${import.meta.dir}/support/spinning-eve.ts`);
Object.assign(process.env, {
  ANTHROPIC_API_KEY: "sk-unused",
  AGENT_DATABASE_URL: "postgres://unused",
});

const HEALTHY_MS = 200;

const agentPids = () =>
  Bun.spawnSync(["pgrep", "-f", "eve-process.ts"])
    .stdout.toString()
    .trim()
    .split("\n")
    .filter(Boolean);

const cpuOf = (pids: readonly string[]) =>
  Bun.spawnSync([
    "ps",
    "-o",
    "pid=,pcpu=,args=",
    "-p",
    [process.pid, ...pids].join(","),
  ])
    .stdout.toString()
    .trim();

it.live(Harness, 120_000)("the agent runs outside the API process", (it) => {
  it.effect(
    "keeps /healthz fast while a turn spins, then kills the agent and cancels its run",
    () =>
      Effect.gen(function* () {
        const ledger = yield* serveLedger;
        const eve = Option.getOrThrow(yield* Eve);
        const get = (path: string) =>
          Effect.tryPromise(() =>
            eve
              .fetch(new Request(`http://agent${path}`))
              .then((response) => response.json())
          );
        yield* get(CANCELLED_ROUTE).pipe(
          Effect.retry(
            Schedule.spaced("200 millis").pipe(Schedule.upTo("30 seconds"))
          )
        );
        const [spinning] = agentPids();

        const api = Bun.serve({ port: 0, fetch: (request) => ledger(request) });
        yield* Effect.addFinalizer(() => Effect.promise(() => api.stop()));

        eve
          .fetch(
            new Request("http://agent/eve/v1/slack", {
              method: "POST",
              body: "{}",
            })
          )
          .catch(() => null);

        const latencies: number[] = [];
        let cpu = "";
        const deadline =
          Date.now() + Duration.toMillis(AGENT_DEADLINES.stall) + 5000;
        while (Date.now() < deadline) {
          const started = performance.now();
          const response = yield* Effect.promise(() =>
            fetch(`http://127.0.0.1:${api.port}/healthz`)
          );
          latencies.push(performance.now() - started);
          expect(response.status).toBe(200);
          if (latencies.length === 20) {
            cpu = cpuOf(agentPids());
          }
          yield* Effect.sleep("200 millis");
        }

        const cancelled = yield* get(CANCELLED_ROUTE).pipe(
          Effect.filterOrFail((runs: string[]) => runs.includes(SPIN_RUN)),
          Effect.retry(
            Schedule.spaced("200 millis").pipe(Schedule.upTo("30 seconds"))
          )
        );
        const respawned = agentPids();
        const sorted = latencies.toSorted((a, b) => a - b);
        console.log({
          healthz: {
            samples: sorted.length,
            p50Ms: sorted[Math.floor(sorted.length / 2)]?.toFixed(1),
            maxMs: sorted.at(-1)?.toFixed(1),
          },
          cpuWhileSpinning: cpu,
          spinning,
          respawned,
          cancelled,
        });

        expect(sorted.at(-1)).toBeLessThan(HEALTHY_MS);
        expect(respawned).not.toContain(spinning);
        expect(cancelled).toEqual([SPIN_RUN]);
      }).pipe(Effect.scoped)
  );
});
