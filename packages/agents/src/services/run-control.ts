import { Database } from "@avazal/db/client";
import { user } from "@avazal/db/schema";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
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
  RunView,
} from "@avazal/schema/agents/runs/run";
import { makeBrandedId, makeId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import { eq } from "drizzle-orm";
import { Array as Arr, Context, Effect, Layer, Option } from "effect";
import type { Requester } from "../harness/harness";
import { isRetryable } from "../harness/harness-error";
import { HarnessKeys, rejected } from "../repositories/harness-keys";
import {
  harnessOf,
  type RunRow,
  stateOf,
  viewOf,
} from "../repositories/run-rows";
import { RunStore } from "../repositories/run-store";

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

    const requesterOf = (member: Member) =>
      Effect.promise(() =>
        db
          .select({ name: user.name, email: user.email })
          .from(user)
          .where(eq(user.id, member.userId))
          .limit(1)
      ).pipe(
        Effect.map(Arr.head),
        Effect.map(
          Option.getOrElse((): Requester => ({ name: "Someone", email: "" }))
        )
      );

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
        if (isFinal(stateOf(row)) || row.externalId === null) {
          return yield* finished();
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
              client,
              externalId: row.externalId as string,
            }),
        });
      });

    const record = (row: RunRow, event: RunEvent) =>
      Effect.zipRight(
        store.append(row, [{ event, key: null }]),
        store.wake(row.id)
      );

    const start = Effect.fn("RunControl.start")(function* (
      member: Member,
      draft: RunDraft
    ) {
      const { view, client } = yield* keys.usable(member, draft.credentialId);
      const requester = yield* requesterOf(member);
      const id = yield* makeBrandedId(AgentRunId, "arun");
      const title = draft.title?.trim() || titleFrom(draft.prompt);
      const target =
        view.targets.find((candidate) => candidate.id === draft.targetId) ??
        null;
      const created = yield* store.create({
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
        return yield* Effect.die(new Error("run id collided"));
      }
      const row = created.value;
      yield* store.append(row, [
        {
          event: {
            _tag: "UserMessage",
            messageId: yield* makeId("arev"),
            text: draft.prompt,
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
          title,
          targetId: draft.targetId,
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

    const send = Effect.fn("RunControl.send")(function* (
      member: Member,
      runId: AgentRunId,
      message: FollowUp
    ) {
      const { row, client, externalId } = yield* live(member, runId);
      const delivery = HARNESS_INFO[
        harnessOf(row)
      ].capabilities.delivery.includes(message.delivery)
        ? message.delivery
        : HARNESS_INFO[harnessOf(row)].capabilities.delivery[0];
      yield* client
        .send(externalId, { ...message, delivery })
        .pipe(Effect.mapError(rejected));
      const requester = yield* requesterOf(member);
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
      const { row, client, externalId } = yield* live(member, runId);
      const events = yield* store.events(row.organizationId, row.id, 0);
      const has = (tag: "Asked" | "Answered") =>
        events.some(
          ({ event }) =>
            event._tag === tag && event.questionId === reply.questionId
        );
      if (!has("Asked") || has("Answered")) {
        return yield* questionClosed();
      }
      const delivery = HARNESS_INFO[harnessOf(row)].capabilities.delivery[0];
      yield* client
        .send(externalId, { text: reply.answer, delivery })
        .pipe(Effect.mapError(rejected));
      const requester = yield* requesterOf(member);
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
