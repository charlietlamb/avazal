import { expect } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option } from "effect";
import { RunStore } from "../src/repositories/run-store";
import { RunControl, titleFrom } from "../src/services/run-control";
import {
  AgentsTestLive,
  connectFake,
  grantedRuns,
  revokedRuns,
  startedRun,
  startRun,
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

  it.effect(
    "starting from the same chat message twice runs the agent once",
    () =>
      Effect.gen(function* () {
        const { alice } = yield* tenancy("control-idempotent");
        const store = yield* RunStore;
        const control = yield* RunControl;
        const { id: credentialId } = yield* connectFake(alice);
        const draft = {
          credentialId,
          targetId: "demo",
          prompt: "Check the readme",
          source: {
            _tag: "ChatThread" as const,
            conversationId: ConversationId.make("chcv_idempotent"),
            threadRootId: ExternalId.make("msg_root"),
            messageId: ExternalId.make("msg_root"),
            label: "# general",
          },
          bound: false,
        };
        const first = yield* control.start(alice, draft);
        const second = yield* control.start(alice, draft);
        expect(second.id).toBe(first.id);
        expect(second.externalUrl).toBe(first.externalUrl);
        expect(yield* store.list(alice)).toHaveLength(1);
        const events = yield* store.events(alice.organizationId, first.id, 0);
        expect(
          events.filter(({ event }) => event._tag === "UserMessage")
        ).toHaveLength(1);
      })
  );

  it.effect("a run from a chat thread gets access that ends with it", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("control-access");
      const control = yield* RunControl;
      const direct = yield* startedRun(alice);
      const { id: credentialId } = yield* connectFake(alice);
      const threaded = yield* control.start(alice, {
        credentialId,
        targetId: "demo",
        prompt: "Fix the flaky test",
        source: {
          _tag: "ChatThread",
          conversationId: ConversationId.make("chcv_access"),
          threadRootId: ExternalId.make("msg_access"),
          label: "# general",
        },
        bound: false,
      });
      expect(grantedRuns).toContain(threaded.id);
      expect(grantedRuns).not.toContain(direct.id);
      yield* control.cancel(alice, threaded.id);
      expect(revokedRuns).toContain(threaded.id);
    })
  );

  it.effect("starts without a message each time", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("control-direct");
      const { id } = yield* connectFake(alice);
      const first = yield* startRun(alice, id);
      const second = yield* startRun(alice, id);
      expect(second.id).not.toBe(first.id);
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
