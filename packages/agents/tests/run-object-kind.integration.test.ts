import { expect } from "bun:test";
import { RunStepId } from "@avazal/harnesses/schema/harness-event";
import { refKey } from "@avazal/schema/refs/object-ref";
import { runUrl } from "@avazal/schema/refs/parsers/avazal";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { makeRunObjectKind } from "../src/repositories/run-object-kind";
import { RunStore } from "../src/repositories/run-store";
import {
  AgentsTestLive,
  startedRun,
  tenancy,
} from "./support/agents-test-live";

it.live(AgentsTestLive)("run object kind", (it) => {
  it.effect("shows a run to the whole organization and nobody else", () =>
    Effect.gen(function* () {
      const { alice, bob, carol } = yield* tenancy("run-object");
      const store = yield* RunStore;
      const kind = yield* makeRunObjectKind;
      const run = yield* startedRun(alice);
      yield* store.append(
        { id: run.id, organizationId: alice.organizationId },
        [
          {
            event: {
              _tag: "StepStarted",
              stepId: RunStepId.make("s1"),
              kind: "read",
              title: "README.md",
            },
            key: "s1",
          },
        ]
      );
      const ref = {
        _tag: "Avazal" as const,
        id: run.id,
        message: null,
        thread: null,
      };
      expect(kind.owns(ref)).toBe(true);

      const seenByTeammate = yield* kind.resolve(bob, [ref]);
      expect(seenByTeammate.get(refKey(ref))).toMatchObject({
        _tag: "Run",
        id: run.id,
        url: runUrl(run.id),
        title: "Check the readme",
        harness: "fake",
        target: "acme/demo",
        step: "Reading README.md",
        source: { _tag: "Direct" },
      });

      expect((yield* kind.resolve(carol, [ref])).size).toBe(0);
    })
  );
});
