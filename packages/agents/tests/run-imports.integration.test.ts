import { expect } from "bun:test";
import { archiveElsewhere, startElsewhere } from "@avazal/harnesses/fake/fake";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { Effect } from "effect";
import { RunStore } from "../src/repositories/run-store";
import { RunControl } from "../src/services/run-control";
import { RunImports, RunImportsLive } from "../src/services/run-imports";
import { makeRunWatcher } from "../src/services/run-watcher";
import {
  AgentsTestLive,
  connectFake,
  tenancy,
} from "./support/agents-test-live";

const discover = (member: Member) =>
  Effect.flatMap(RunImports, (imports) => imports.discover(member));

const runsOf = (member: Member) =>
  Effect.flatMap(RunStore, (store) => store.list(member));

it.live(AgentsTestLive)("run imports", (it) => {
  it.effect(
    "a session started in the agent's own app joins the runs list",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const { alice, bob } = yield* tenancy("imports-own");
          yield* connectFake(alice, true);
          startElsewhere("imports-own-a@example.com", "x-own", "Tidy the docs");

          yield* discover(alice);
          yield* discover(bob);
          const [run] = yield* runsOf(alice);
          expect(run).toMatchObject({
            title: "Tidy the docs",
            source: { _tag: "Direct" },
            externalUrl: "https://agents.avazal.test/runs/x-own",
          });
          expect(yield* runsOf(bob)).toHaveLength(0);

          const watcher = yield* makeRunWatcher;
          yield* watcher.tick;
          const control = yield* RunControl;
          const settled = yield* eventually(
            control.snapshot(alice, run?.id ?? ("" as never)),
            ({ run: current }) => current.state === "review"
          );
          expect(settled.events.map(({ event }) => event._tag)).toContain(
            "TextDone"
          );
        })
      )
  );

  it.effect("a session is imported once, even when asked again", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("imports-once");
      yield* connectFake(alice);
      startElsewhere("imports-once-a@example.com", "x-once", "Fix login");
      yield* Effect.all([discover(alice), discover(alice)], {
        concurrency: "unbounded",
      });
      expect(yield* runsOf(alice)).toHaveLength(1);
    })
  );

  it.effect("a session archived in the agent's app is archived here", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const { alice } = yield* tenancy("imports-archived");
        yield* connectFake(alice);
        const email = "imports-archived-a@example.com";
        startElsewhere(email, "x-kept", "Keep me");
        startElsewhere(email, "x-gone", "Archive me");
        yield* discover(alice);
        const watcher = yield* makeRunWatcher;
        yield* watcher.tick;
        yield* eventually(runsOf(alice), (runs) =>
          runs.every(({ state }) => state === "review")
        );
        archiveElsewhere(email, "x-gone");
        yield* discover(alice).pipe(Effect.provide(RunImportsLive));
        const states = new Map(
          (yield* runsOf(alice)).map(({ title, state }) => [title, state])
        );
        expect(states.get("Archive me")).toBe("done");
        expect(states.get("Keep me")).toBe("review");
      })
    )
  );

  it.effect("an archived session is never imported", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("imports-never");
      yield* connectFake(alice);
      const email = "imports-never-a@example.com";
      startElsewhere(email, "x-never", "Old work");
      archiveElsewhere(email, "x-never");
      yield* discover(alice);
      expect(yield* runsOf(alice)).toHaveLength(0);
    })
  );

  it.effect("nothing is imported without a key", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("imports-keyless");
      startElsewhere("imports-keyless-a@example.com", "x-keyless", "Nope");
      yield* discover(alice);
      expect(yield* runsOf(alice)).toHaveLength(0);
    })
  );
});
