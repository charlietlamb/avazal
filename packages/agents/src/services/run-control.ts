import { Database } from "@avazal/db/client";
import { deliveriesOf, isMirrored } from "@avazal/schema/agents/runs/catalog";
import {
  AgentRejected,
  type CredentialNotFound,
  QuestionClosed,
  RunFinished,
  RunNotFound,
} from "@avazal/schema/agents/runs/errors";
import {
  type Envelope,
  isFinal,
  type RunEvent,
} from "@avazal/schema/agents/runs/events";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type {
  FollowUp,
  RunAnswer,
  RunDraft,
  RunSource,
  RunView,
} from "@avazal/schema/agents/runs/run";
import type { RunOverlap } from "@avazal/schema/ambient/triggers/errors";
import { makeBrandedId, makeId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import { Context, Effect, Layer, Option } from "effect";
import { isRetryable } from "../harness/harness-error";
import { RunReplies } from "../ports/run-replies";
import { HarnessKeys, rejected } from "../repositories/harness-keys";
import { requesterOf } from "../repositories/requesters";
import {
  harnessOf,
  type RunRow,
  stateOf,
  viewOf,
} from "../repositories/run-rows";
import {
  type DailyRunLimit,
  type NewRun,
  type RunQuota,
  RunStore,
  type StartSnapshot,
} from "../repositories/run-store";
import { messageRunId } from "./run-ids";

export interface RunSnapshotData {
  readonly events: readonly Envelope[];
  readonly run: RunView;
}

export interface RunControlShape {
  readonly answer: (
    member: Member,
    runId: AgentRunId,
    answer: RunAnswer
  ) => Effect.Effect<
    void,
    RunNotFound | RunFinished | QuestionClosed | AgentRejected
  >;
  readonly cancel: (
    member: Member,
    runId: AgentRunId
  ) => Effect.Effect<void, RunNotFound | AgentRejected>;
  readonly send: (
    member: Member,
    runId: AgentRunId,
    message: FollowUp
  ) => Effect.Effect<void, RunNotFound | RunFinished | AgentRejected>;
  readonly snapshot: (
    member: Member,
    runId: AgentRunId
  ) => Effect.Effect<RunSnapshotData, RunNotFound>;
  readonly start: (
    member: Member,
    draft: RunDraft
  ) => Effect.Effect<RunView, CredentialNotFound | AgentRejected>;
  readonly startForTrigger: (
    member: Member,
    draft: RunDraft,
    origin: RunOrigin
  ) => Effect.Effect<
    RunView,
    CredentialNotFound | AgentRejected | DailyRunLimit | RunOverlap
  >;
}

export interface RunOrigin {
  readonly approvals: StartSnapshot;
  readonly quota: RunQuota;
  readonly runId: AgentRunId;
}

export class RunControl extends Context.Tag("@avazal/agents/RunControl")<
  RunControl,
  RunControlShape
>() {}

const TITLE_LENGTH = 80;

export const titleFrom = (prompt: string) => {
  const line = prompt.split("\n").find((text) => text.trim() !== "") ?? prompt;
  const chars = Array.from(line.trim());
  return chars.length > TITLE_LENGTH
    ? `${chars.slice(0, TITLE_LENGTH - 1).join("")}…`
    : chars.join("");
};

const runIdFor = (
  organizationId: string,
  credentialId: string,
  source: RunSource
) =>
  source._tag === "ChatThread" && source.messageId !== undefined
    ? Effect.succeed(
        messageRunId(
          organizationId,
          source.conversationId,
          source.messageId,
          credentialId
        )
      )
    : makeBrandedId(AgentRunId, "arun");

const notFound = () =>
  new RunNotFound({ message: "No run with that id is yours." });

const finished = () =>
  new RunFinished({ message: "This run has ended. Start a new run instead." });

const questionClosed = () =>
  new QuestionClosed({ message: "That question is no longer open." });

const keyGone = () =>
  new AgentRejected({
    reason: "rejected",
    message: "The agent key for this run was removed.",
  });

export const RunControlLive = Layer.effect(
  RunControl,
  Effect.gen(function* () {
    const db = yield* Database;
    const store = yield* RunStore;
    const keys = yield* HarnessKeys;
    const replies = yield* RunReplies;

    const owned = (member: Member, runId: AgentRunId) =>
      store.find(member, runId).pipe(
        Effect.flatMap(
          Option.match({
            onNone: () => Effect.fail(notFound()),
            onSome: Effect.succeed,
          })
        )
      );

    const live = (member: Member, runId: AgentRunId) =>
      Effect.gen(function* () {
        const row = yield* owned(member, runId);
        const externalId = row.externalId;
        if (isFinal(stateOf(row)) || externalId === null) {
          return yield* finished();
        }
        if (isMirrored(harnessOf(row), row.credentialId)) {
          return {
            row,
            deliver: (message: FollowUp) => replies.ask(row, message.text),
          };
        }
        const opened = yield* keys.open(
          row.organizationId,
          row.credentialId ?? ""
        );
        return yield* Option.match(opened, {
          onNone: () => Effect.fail(keyGone()),
          onSome: ({ client }) =>
            Effect.succeed({
              row,
              deliver: (message: FollowUp) =>
                client
                  .send(externalId, message)
                  .pipe(Effect.mapError(rejected)),
            }),
        });
      });

    const record = (row: RunRow, event: RunEvent) =>
      Effect.zipRight(
        store.append(row, [
          { event, key: null },
          { event: { _tag: "StateChanged", state: "working" }, key: null },
        ]),
        store.wake(row.id)
      );

    const launch = <E>(
      member: Member,
      draft: RunDraft,
      id: AgentRunId,
      insert: (run: NewRun) => Effect.Effect<Option.Option<RunRow>, E>
    ) =>
      Effect.gen(function* () {
        const { view, client } = yield* keys.usable(member, draft.credentialId);
        const requester = yield* requesterOf(db, member);
        const title = draft.title?.trim() || titleFrom(draft.prompt);
        const target =
          view.targets.find((candidate) => candidate.id === draft.targetId) ??
          null;
        const created = yield* insert({
          id,
          organizationId: member.organizationId,
          requesterUserId: member.userId,
          credentialId: view.id,
          harness: view.harness,
          title,
          target,
          state: "queued",
          externalId: null,
          externalUrl: null,
          source: draft.source,
          bound: draft.bound,
          cursor: null,
        });
        if (Option.isNone(created)) {
          return yield* store.find(member, id).pipe(
            Effect.flatMap(
              Option.match({
                onNone: () => Effect.die(new Error("run id collided")),
                onSome: (existing) => Effect.succeed(viewOf(existing)),
              })
            )
          );
        }
        const row = created.value;
        yield* store.append(row, [
          {
            event: {
              _tag: "UserMessage",
              messageId: yield* makeId("arev"),
              text: draft.prompt,
              images: draft.images,
              by: requester.name,
              via: "avazal",
            },
            key: "prompt",
          },
        ]);
        const external = yield* client
          .start({
            requestId: id,
            prompt: draft.prompt,
            images: draft.images ?? [],
            title,
            targetId: draft.targetId,
            captainId: draft.captainId ?? null,
            requester,
            secrets: {},
          })
          .pipe(
            Effect.tapError((error) =>
              Effect.zipRight(
                store.append(row, [
                  {
                    event: {
                      _tag: "StateChanged",
                      state: "failed",
                      detail: error.message,
                    },
                    key: "start-failed",
                  },
                ]),
                store.stop(id)
              )
            ),
            Effect.mapError(rejected)
          );
        yield* store.attach(id, external);
        yield* store.wake(id);
        if (view.status === "broken") {
          yield* keys.mark(view.id, "ok");
        }
        return viewOf({
          ...row,
          externalId: external.id,
          externalUrl: external.url,
        });
      });

    const start = Effect.fn("RunControl.start")(function* (
      member: Member,
      draft: RunDraft
    ) {
      const id = yield* runIdFor(
        member.organizationId,
        draft.credentialId,
        draft.source
      );
      return yield* launch(member, draft, id, store.create);
    });

    const startForTrigger = Effect.fn("RunControl.startForTrigger")(
      (member: Member, draft: RunDraft, origin: RunOrigin) =>
        launch(member, draft, origin.runId, (run) =>
          store.createWithin(run, origin.quota, origin.approvals)
        )
    );

    const send = Effect.fn("RunControl.send")(function* (
      member: Member,
      runId: AgentRunId,
      message: FollowUp
    ) {
      const { row, deliver } = yield* live(member, runId);
      const deliveries = deliveriesOf(harnessOf(row), row.credentialId);
      const delivery = deliveries.includes(message.delivery)
        ? message.delivery
        : deliveries[0];
      yield* deliver({ ...message, delivery });
      const requester = yield* requesterOf(db, member);
      yield* record(row, {
        _tag: "UserMessage",
        messageId: yield* makeId("arev"),
        text: message.text,
        by: requester.name,
        via: "avazal",
        delivery,
      });
    });

    const answer = Effect.fn("RunControl.answer")(function* (
      member: Member,
      runId: AgentRunId,
      reply: RunAnswer
    ) {
      const { row, deliver } = yield* live(member, runId);
      const events = yield* store.events(row.organizationId, row.id, 0);
      const has = (tag: "Asked" | "Answered") =>
        events.some(
          ({ event }) =>
            event._tag === tag && event.questionId === reply.questionId
        );
      if (!has("Asked") || has("Answered")) {
        return yield* questionClosed();
      }
      yield* deliver({
        text: reply.answer,
        delivery: deliveriesOf(harnessOf(row), row.credentialId)[0],
      });
      const requester = yield* requesterOf(db, member);
      yield* record(row, {
        _tag: "Answered",
        questionId: reply.questionId,
        answer: reply.answer,
        by: requester.name,
      });
    });

    const cancel = Effect.fn("RunControl.cancel")(function* (
      member: Member,
      runId: AgentRunId
    ) {
      const row = yield* owned(member, runId);
      if (isFinal(stateOf(row))) {
        return;
      }
      const opened = yield* keys.open(
        row.organizationId,
        row.credentialId ?? ""
      );
      if (Option.isSome(opened) && row.externalId !== null) {
        yield* opened.value.client.cancel(row.externalId).pipe(
          Effect.catchIf(
            (error) => !isRetryable(error),
            (error) =>
              Effect.logWarning("agent refused the cancel").pipe(
                Effect.annotateLogs({ runId: row.id, reason: error.message })
              )
          ),
          Effect.mapError(rejected)
        );
      }
      yield* store.append(row, [
        {
          event: { _tag: "StateChanged", state: "cancelled" },
          key: "cancelled",
        },
      ]);
      yield* store.stop(row.id);
    });

    return RunControl.of({
      start,
      startForTrigger,
      snapshot: (member, runId) =>
        Effect.gen(function* () {
          const row = yield* owned(member, runId);
          const events = yield* store.events(row.organizationId, row.id, 0);
          const lastSeq = events.at(-1)?.seq ?? row.lastSeq;
          return { run: viewOf({ ...row, lastSeq }), events };
        }).pipe(Effect.withSpan("RunControl.snapshot")),
      send,
      answer,
      cancel,
    });
  })
);
