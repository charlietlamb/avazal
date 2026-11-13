import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option } from "effect";
import { RunStore } from "../src/repositories/run-store";
import { RunControl, titleFrom } from "../src/services/run-control";
import {
  AgentsTestLive,
  startedRun,
  tenancy,
} from "./support/agents-test-live";

const rowOf = (runId: string) =>
  Effect.flatMap(RunStore, (store) =>
    Effect.map(store.row(runId), Option.getOrThrow)
  );

it.live(AgentsTestLive)("run control", (it) => {
  it.effect("cancels locally when the agent refuses the cancel", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("control-refused");
      const store = yield* RunStore;
      const control = yield* RunControl;
      const run = yield* startedRun(alice);
      yield* store.attach(run.id, { id: "fake_gone", url: null });
      yield* control.cancel(alice, run.id);
      const row = yield* rowOf(run.id);
      expect(row.state).toBe("cancelled");
      expect(row.watch).toBe(false);
    })
  );

  it.effect("a late message never re-arms a cancelled run", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("control-late");
      const store = yield* RunStore;
      const control = yield* RunControl;
      const run = yield* startedRun(alice);
      yield* control.cancel(alice, run.id);
      yield* store.wake(run.id);
      expect((yield* rowOf(run.id)).watch).toBe(false);
    })
  );

  it.effect("only answers a question that is still open", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("control-answer");
      const store = yield* RunStore;
      const control = yield* RunControl;
      const run = yield* startedRun(alice);
      const row = { id: run.id, organizationId: alice.organizationId };
      const unknown = yield* Effect.flip(
        control.answer(alice, run.id, { questionId: "nope", answer: "Yes" })
      );
      expect(unknown._tag).toBe("QuestionClosed");
      yield* store.append(row, [
        {
          event: { _tag: "Asked", questionId: "q1", text: "PR?", options: [] },
          key: "ask",
        },
      ]);
      const reply = { questionId: "q1", answer: "Yes" };
      yield* control.answer(alice, run.id, reply);
      const twice = yield* Effect.flip(control.answer(alice, run.id, reply));
      expect(twice._tag).toBe("QuestionClosed");
    })
  );

  it.effect("titles never split an emoji", () =>
    Effect.sync(() => {
      const title = titleFrom(`${"a".repeat(78)}😀😀😀`);
      expect(Array.from(title)).toHaveLength(80);
      expect(title.endsWith("a😀…")).toBe(true);
    })
  );
});
