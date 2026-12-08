import { expect } from "bun:test";
import { FAKE_CAPTAINS } from "@avazal/harnesses/fake/fake";
import { RunQuestionId } from "@avazal/harnesses/schema/harness-event";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { Chunk, Effect, Option, Stream } from "effect";
import { Connections } from "../src/repositories/connections";
import { RunStore } from "../src/repositories/run-store";
import { RunCaptains } from "../src/services/run-captains";
import { RunControl } from "../src/services/run-control";
import { titleFrom } from "../src/services/run-title";
import {
  AgentsTestLive,
  connectFake,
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
        control.answer(alice, run.id, {
          questionId: RunQuestionId.make("nope"),
          answer: "Yes",
        })
      );
      expect(unknown._tag).toBe("QuestionClosed");
      yield* store.append(row, [
        {
          event: {
            _tag: "Asked",
            questionId: RunQuestionId.make("q1"),
            text: "PR?",
            options: [],
          },
          key: "ask",
        },
      ]);
      const reply = { questionId: RunQuestionId.make("q1"), answer: "Yes" };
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
        const { id: connectionId } = yield* connectFake(alice);
        const draft = {
          connectionId,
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

  it.effect("starts without a message each time", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("control-direct");
      const { id } = yield* connectFake(alice);
      const first = yield* startRun(alice, id);
      const second = yield* startRun(alice, id);
      expect(second.id).not.toBe(first.id);
    })
  );

  it.effect("lists captains only for keys the member can use", () =>
    Effect.gen(function* () {
      const { alice, carol } = yield* tenancy("control-captains");
      const captains = yield* RunCaptains;
      const { id } = yield* connectFake(alice);
      expect(yield* captains.list(alice, id, "demo")).toEqual(FAKE_CAPTAINS);
      expect(yield* captains.list(alice, id, "docs")).toEqual([]);
      const stranger = yield* Effect.flip(captains.list(carol, id, "demo"));
      expect(stranger._tag).toBe("ConnectionNotFound");
    })
  );

  it.effect("hands the chosen captain to the agent", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("control-crew");
      const control = yield* RunControl;
      const connections = yield* Connections;
      const { id: connectionId } = yield* connectFake(alice);
      const run = yield* control.start(alice, {
        connectionId,
        targetId: "demo",
        captainId: "cap_ada",
        prompt: "Fix invite links",
        source: { _tag: "Direct" },
        bound: false,
      });
      const { externalId } = yield* rowOf(run.id);
      const { client } = yield* connections.resolve(alice, connectionId);
      const frames = yield* Stream.runCollect(
        client.events?.(externalId ?? "", Option.none()) ?? Stream.empty
      );
      expect(
        Chunk.toArray(frames).some(
          ({ event }) =>
            event?._tag === "TextDone" &&
            event.text.includes("Fix invite links for Ada's crew")
        )
      ).toBe(true);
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
