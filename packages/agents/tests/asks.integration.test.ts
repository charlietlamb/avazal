import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { agentAsk } from "@avazal/db/schema";
import { RunStepId } from "@avazal/harnesses/schema/harness-event";
import { NotUndoable } from "@avazal/schema/agents/runs/decisions-api";
import { undoState } from "@avazal/schema/agents/runs/describe";
import type { RunEvent, UndoToken } from "@avazal/schema/agents/runs/events";
import { foldAll } from "@avazal/schema/agents/runs/fold";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { emptyTranscript } from "@avazal/schema/agents/runs/transcript";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { RunStore } from "../src/repositories/run-store";
import { Asks, AsksLive } from "../src/services/asks";
import { RunEffects, RunUndo, RunUndoLive } from "../src/services/run-undo";
import {
  AgentsTestLive,
  startedRun,
  tenancy,
} from "./support/agents-test-live";

const reverted: string[] = [];
const stuck = new Set<string>();

const FakeEffects = Layer.succeed(RunEffects, {
  revert: (_member, token) =>
    stuck.delete(token.ref)
      ? Effect.fail(new NotUndoable({ message: "stuck" }))
      : Effect.sync(() => {
          reverted.push(token.ref);
        }),
});

const TestLive = Layer.mergeAll(AsksLive, RunUndoLive).pipe(
  Layer.provideMerge(FakeEffects),
  Layer.provideMerge(AgentsTestLive)
);

const send = {
  tool: "messages_create",
  input: { conversation: "chcv_1", text: "Fixed" },
};

const runFor = (member: Member) =>
  Effect.map(startedRun(member), (run) => ({
    id: run.id,
    organizationId: member.organizationId,
  }));

const transcriptOf = (member: Member, runId: string) =>
  Effect.flatMap(RunStore, (store) =>
    Effect.map(store.events(member.organizationId, runId, 0), (events) =>
      foldAll(emptyTranscript, events)
    )
  );

const failure = <A, E extends { readonly _tag: string }, R>(
  effect: Effect.Effect<A, E, R>
) => Effect.map(Effect.flip(effect), (error) => error._tag);

const effectStep = (id: string, ref: string): readonly RunEvent[] => {
  const stepId = RunStepId.make(id);
  const undo: UndoToken = { tool: "tasks_create", ref };
  return [
    { _tag: "StepStarted", stepId, kind: "tool", title: "tasks_create" },
    { _tag: "StepFinished", stepId, outcome: "ok", risk: "inApp", undo },
  ];
};

it.live(TestLive)("asks", (it) => {
  it.effect("an ask waits for the requester and unlocks its action once", () =>
    Effect.gen(function* () {
      const { alice, bob } = yield* tenancy("asks-approve");
      const asks = yield* Asks;
      const run = yield* runFor(alice);
      const askId = yield* asks.create(run, {
        question: "Post the fix to #eng?",
        action: send,
      });
      const waiting = yield* transcriptOf(alice, run.id);
      expect(waiting.state).toBe("needs_input");
      expect((yield* asks.pending(alice)).map(({ id }) => id)).toEqual([askId]);
      expect(yield* asks.pending(bob)).toEqual([]);
      expect(yield* asks.unlocks(run.id, send)).toBe(false);
      expect(
        yield* failure(asks.decide(bob, askId, { decision: "approved" }))
      ).toBe("NotApprover");
      yield* asks.decide(alice, askId, { decision: "approved" });
      expect(
        yield* failure(asks.decide(alice, askId, { decision: "dismissed" }))
      ).toBe("QuestionClosed");
      const answered = yield* transcriptOf(alice, run.id);
      expect(answered.state).toBe("working");
      expect(answered.parts.at(-1)).toMatchObject({
        _tag: "Question",
        action: send,
        answer: { decision: "approved", text: "Approved" },
      });
      expect(
        yield* asks.unlocks(run.id, {
          tool: send.tool,
          input: { text: "Fixed", conversation: "chcv_1" },
        })
      ).toBe(true);
      expect(yield* asks.unlocks(run.id, send)).toBe(false);
    })
  );

  it.effect("concurrent structured approval retries create one owner ask", () =>
    Effect.gen(function* () {
      const { alice, bob } = yield* tenancy("structured-ask");
      const asks = yield* Asks;
      const run = yield* runFor(alice);
      const input = {
        question: "Post the fix?",
        action: send,
        approval: { requestId: "first", approver: alice.userId, blocker: true },
      };
      const ids = yield* Effect.all(
        [asks.createApproval(run, input), asks.createApproval(run, input)],
        { concurrency: 2 }
      );
      expect(ids[0]).toBe(ids[1]);
      expect((yield* asks.pending(alice)).map(({ id }) => id)).toEqual([
        ids[0],
      ]);
      expect(yield* asks.pending(bob)).toEqual([]);
      expect(
        yield* failure(
          asks.createApproval(run, {
            ...input,
            question: "Changed",
          })
        )
      ).toBe("ApprovalConflict");
      expect(
        yield* failure(
          asks.createApproval(run, {
            ...input,
            approval: { ...input.approval, approver: bob.userId },
          })
        )
      ).toBe("NotApprover");
      const store = yield* RunStore;
      const events = yield* store.events(run.organizationId, run.id, 0);
      expect(events.filter(({ event }) => event._tag === "Asked")).toHaveLength(
        1
      );
      const db = yield* Database;
      const [row] = yield* Effect.promise(() =>
        db.select().from(agentAsk).where(eq(agentAsk.id, ids[0]))
      );
      expect(row?.request).toBeInstanceOf(Uint8Array);
      expect(row?.requestLookup).toBeInstanceOf(Uint8Array);
      expect(
        yield* asks.createApproval(run, {
          ...input,
          approval: { ...input.approval, requestId: "FIRST" },
        })
      ).not.toBe(ids[0]);
    })
  );

  it.effect(
    "one pending approval transition wins and only its run can read it",
    () =>
      Effect.gen(function* () {
        const { alice, bob } = yield* tenancy("approval-transition");
        const asks = yield* Asks;
        const run = yield* runFor(alice);
        const otherRun = yield* runFor(alice);
        const create = (requestId: string) =>
          asks.createApproval(run, {
            question: "Post the fix?",
            action: send,
            approval: { requestId, approver: alice.userId, blocker: true },
          });
        const id = yield* create("decide");
        expect(yield* failure(asks.approvalStatus(otherRun, id))).toBe(
          "AskNotFound"
        );
        expect(yield* failure(asks.withdrawApproval(otherRun, id))).toBe(
          "AskNotFound"
        );
        expect(
          yield* failure(asks.decide(bob, id, { decision: "approved" }))
        ).toBe("NotApprover");
        const withdrawn = yield* create("withdraw");
        yield* asks.withdrawApproval(run, withdrawn);
        yield* asks.withdrawApproval(run, withdrawn);
        expect(
          yield* failure(
            asks.decide(alice, withdrawn, { decision: "approved" })
          )
        ).toBe("QuestionClosed");
        expect(yield* asks.approvalStatus(run, withdrawn)).toEqual({
          askId: withdrawn,
          status: "withdrawn",
        });
        const input = { ...send.input, text: "Edited fix" };
        yield* asks.decide(alice, id, { decision: "edited", input });
        expect(yield* failure(asks.withdrawApproval(run, id))).toBe(
          "QuestionClosed"
        );
        expect(yield* asks.approvalStatus(run, id)).toEqual({
          askId: id,
          status: "edited",
          answer: { decision: "edited", input },
        });
        expect(yield* create("decide")).toBe(id);
        expect(yield* asks.pending(alice)).toEqual([]);
        expect((yield* transcriptOf(alice, run.id)).state).toBe("working");
      })
  );

  it.effect("owner decision and runner withdrawal cannot both win", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("approval-race");
      const asks = yield* Asks;
      const run = yield* runFor(alice);
      const id = yield* asks.createApproval(run, {
        question: "Ready?",
        action: send,
        approval: { requestId: "race", approver: alice.userId, blocker: true },
      });
      const results = yield* Effect.all(
        [
          Effect.either(asks.decide(alice, id, { decision: "approved" })),
          Effect.either(asks.withdrawApproval(run, id)),
        ],
        { concurrency: 2 }
      );
      expect(results.map(({ _tag }) => _tag).sort()).toEqual(["Left", "Right"]);
      expect(yield* asks.approvalStatus(run, id)).toMatchObject({
        status: results[0]._tag === "Right" ? "approved" : "withdrawn",
      });
      const store = yield* RunStore;
      const events = yield* store.events(run.organizationId, run.id, 0);
      expect(
        events.filter(({ event }) => event._tag === "Answered")
      ).toHaveLength(1);
    })
  );

  it.effect(
    "expired and terminal-run approvals cannot be approved or withdrawn",
    () =>
      Effect.gen(function* () {
        const { alice } = yield* tenancy("approval-expiry");
        const db = yield* Database;
        const asks = yield* Asks;
        const run = yield* runFor(alice);
        const create = (requestId: string) =>
          asks.createApproval(run, {
            question: "Ready?",
            action: send,
            approval: { requestId, approver: alice.userId, blocker: true },
          });
        const expired = yield* create("expired");
        yield* Effect.promise(() =>
          db
            .update(agentAsk)
            .set({ expiresAt: new Date(0) })
            .where(eq(agentAsk.id, expired))
        );
        expect(yield* asks.approvalStatus(run, expired)).toEqual({
          askId: expired,
          status: "expired",
        });
        expect(
          yield* failure(asks.decide(alice, expired, { decision: "approved" }))
        ).toBe("AskExpired");
        expect(yield* failure(asks.withdrawApproval(run, expired))).toBe(
          "AskExpired"
        );
        const terminal = yield* create("terminal");
        const store = yield* RunStore;
        yield* store.append(run, [
          { event: { _tag: "StateChanged", state: "done" }, key: null },
        ]);
        expect(yield* asks.pending(alice)).toEqual([]);
        expect(
          yield* failure(asks.decide(alice, terminal, { decision: "approved" }))
        ).toBe("QuestionClosed");
        expect(yield* failure(asks.withdrawApproval(run, terminal))).toBe(
          "QuestionClosed"
        );
        expect(yield* failure(create("new"))).toBe("QuestionClosed");
      })
  );

  it.effect("an edited approval unlocks only the edited input", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("asks-edit");
      const asks = yield* Asks;
      const run = yield* runFor(alice);
      const askId = yield* asks.create(run, {
        question: "Post this?",
        action: send,
      });
      const edited = { ...send.input, text: "Fixed in 1.2" };
      yield* asks.decide(alice, askId, { decision: "edited", input: edited });
      expect(yield* asks.unlocks(run.id, send)).toBe(false);
      expect(
        yield* asks.unlocks(run.id, { tool: send.tool, input: edited })
      ).toBe(true);
    })
  );

  it.effect("a dismissed ask unlocks nothing", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("asks-dismiss");
      const asks = yield* Asks;
      const run = yield* runFor(alice);
      const askId = yield* asks.create(run, {
        question: "Post?",
        action: send,
      });
      yield* asks.decide(alice, askId, { decision: "dismissed" });
      expect(yield* asks.unlocks(run.id, send)).toBe(false);
    })
  );
});

it.live(TestLive)("undo", (it) => {
  const finishedRun = (member: Member, steps: readonly RunEvent[]) =>
    Effect.gen(function* () {
      const store = yield* RunStore;
      const run = yield* runFor(member);
      yield* store.append(
        run,
        [...steps, { _tag: "StateChanged", state: "done" } as const].map(
          (event) => ({ event, key: null })
        )
      );
      return run.id as AgentRunId;
    });

  it.effect("undoing a step reverts it once and keeps the run done", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("undo-step");
      const undo = yield* RunUndo;
      const runId = yield* finishedRun(alice, effectStep("avazal:a", "step-a"));
      yield* undo.step(alice, runId, "avazal:a");
      expect(yield* failure(undo.step(alice, runId, "avazal:a"))).toBe(
        "NotUndoable"
      );
      const transcript = yield* transcriptOf(alice, runId);
      expect(transcript.state).toBe("done");
      const steps = transcript.parts.flatMap((part) =>
        part._tag === "Steps" ? part.steps : []
      );
      expect(steps.map(undoState)).toEqual(["undone"]);
      expect(reverted.filter((ref) => ref === "step-a")).toEqual(["step-a"]);
    })
  );

  it.effect(
    "undoing a run reverts newest first; a failed revert keeps it done until a retry",
    () =>
      Effect.gen(function* () {
        const { alice, bob } = yield* tenancy("undo-run");
        const undo = yield* RunUndo;
        const runId = yield* finishedRun(alice, [
          ...effectStep("avazal:1", "run-1"),
          ...effectStep("avazal:2", "run-2"),
        ]);
        expect(yield* failure(undo.run(bob, runId))).toBe("RunNotFound");
        stuck.add("run-1");
        expect(yield* failure(undo.run(alice, runId))).toBe("NotUndoable");
        expect((yield* transcriptOf(alice, runId)).state).toBe("done");
        yield* undo.run(alice, runId);
        expect((yield* transcriptOf(alice, runId)).state).toBe("undone");
        expect(reverted.filter((ref) => ref.startsWith("run-"))).toEqual([
          "run-2",
          "run-1",
        ]);
        expect(yield* failure(undo.run(alice, runId))).toBe("NotUndoable");
      })
  );

  it.effect("a run still going can't be undone as a whole", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("undo-live");
      const undo = yield* RunUndo;
      const run = yield* runFor(alice);
      expect(yield* failure(undo.run(alice, run.id as AgentRunId))).toBe(
        "NotUndoable"
      );
    })
  );
});
