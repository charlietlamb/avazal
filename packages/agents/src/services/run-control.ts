import { Database } from "@avazal/db/client";
import type { HarnessClient } from "@avazal/harnesses/harness";
import { isRetryable, rejected } from "@avazal/harnesses/harness-error";
import { AgentRejected } from "@avazal/harnesses/schema/agent-rejected";
import type {
  CaptainSnapshot,
  HarnessId,
} from "@avazal/harnesses/schema/harness";
import { resolveModel } from "@avazal/harnesses/schema/models";
import { isFinal } from "@avazal/harnesses/schema/run-state";
import { accessKindOf } from "@avazal/schema/agents/connections/access";
import {
  type ConnectionNotFound,
  QuestionClosed,
  RunFinished,
  RunNotFound,
} from "@avazal/schema/agents/runs/errors";
import type { Envelope, RunEvent } from "@avazal/schema/agents/runs/events";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { routeOf } from "@avazal/schema/agents/runs/routes";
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
import { startOnce } from "@avazal/triggers/runs/start-once";
import { Array as Arr, Context, Effect, Layer, Match, Option } from "effect";
import { RepoAccess, usesRepos } from "../ports/repo-access";
import { RunApprovalAccess } from "../ports/run-approval-access";
import { RunTodoContext } from "../ports/run-todo-context";
import { Connections } from "../repositories/connections";
import { requesterOf } from "../repositories/requesters";
import {
  accessOf,
  harnessOf,
  type RunRow,
  stateOf,
  viewOf,
} from "../repositories/run-rows";
import { RunStore } from "../repositories/run-store";
import type {
  DailyRunLimit,
  HourlyRunLimit,
  NewRun,
  RunQuota,
  StartSnapshot,
} from "../repositories/run-store-shape";
import { Harnesses } from "./harnesses";
import { messageRunId } from "./run-ids";
import { makeSessionOf } from "./run-sessions";
import { titleFrom } from "./run-title";
import { SessionLinks, SessionLinksLive } from "./session-links";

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
    message: FollowUp,
    messageId?: string
  ) => Effect.Effect<void, RunNotFound | RunFinished | AgentRejected>;
  readonly snapshot: (
    member: Member,
    runId: AgentRunId
  ) => Effect.Effect<RunSnapshotData, RunNotFound>;
  readonly start: (
    member: Member,
    draft: RunDraft
  ) => Effect.Effect<RunView, ConnectionNotFound | AgentRejected>;
  readonly startForTodo: <E>(
    member: Member,
    draft: RunDraft,
    reserve: Effect.Effect<AgentRunId, E>
  ) => Effect.Effect<RunView, ConnectionNotFound | AgentRejected | E>;
  readonly startForTrigger: (
    member: Member,
    draft: RunDraft,
    origin: RunOrigin
  ) => Effect.Effect<
    RunView,
    | ConnectionNotFound
    | AgentRejected
    | DailyRunLimit
    | HourlyRunLimit
    | RunOverlap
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

const runIdFor = (
  organizationId: string,
  connectionId: string,
  source: RunSource
) =>
  source._tag === "ChatThread" && source.messageId !== undefined
    ? Effect.succeed(
        messageRunId(
          organizationId,
          source.conversationId,
          source.messageId,
          connectionId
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

const noMessages = () =>
  new AgentRejected({
    reason: "rejected",
    message: "This agent can't take messages here. Open it to reply.",
  });

const noRoute = () =>
  new AgentRejected({
    reason: "rejected",
    message: "This agent can't start runs with that connection.",
  });

const captainOf = (
  client: HarnessClient,
  { captainId, targetId }: RunDraft
): Effect.Effect<CaptainSnapshot | null> =>
  captainId === undefined || targetId === null || client.captains === undefined
    ? Effect.succeed(null)
    : client.captains(targetId).pipe(
        Effect.map(
          (captains) =>
            captains
              .filter((captain) => captain.id === captainId)
              .map(({ id, name, avatar, crew }) => ({ id, name, avatar, crew }))
              .at(0) ?? null
        ),
        Effect.orElseSucceed(() => null)
      );

export const RunControlLive = Layer.effect(
  RunControl,
  Effect.gen(function* () {
    const db = yield* Database;
    const store = yield* RunStore;
    const connections = yield* Connections;
    const harnesses = yield* Harnesses;
    const repos = yield* RepoAccess;
    const sessionOf = yield* makeSessionOf;
    const sessionLinks = yield* SessionLinks;
    const approvalAccess = yield* Effect.serviceOption(RunApprovalAccess);
    const todoContext = yield* Effect.serviceOption(RunTodoContext);

    const secretsFor = (
      member: Member,
      harness: HarnessId,
      targetId: string | null
    ) =>
      targetId !== null && usesRepos(harnesses.get(harness))
        ? repos.secrets(member.organizationId, targetId)
        : Effect.succeed({});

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
        const route = routeOf(harnessOf(row), accessOf(row));
        const send = Option.flatMapNullable(
          yield* sessionOf(row),
          (client) => client.send
        );
        if (Option.isNone(route) || Option.isNone(send)) {
          return yield* Effect.fail(keyGone());
        }
        const deliveries = route.value.delivery;
        if (!Arr.isNonEmptyReadonlyArray(deliveries)) {
          return yield* Effect.fail(noMessages());
        }
        return {
          row,
          deliveries,
          deliver: (message: FollowUp) =>
            send.value(externalId, message).pipe(Effect.mapError(rejected)),
        };
      });

    const record = (row: RunRow, event: RunEvent) =>
      Effect.zipRight(
        store.append(row, [
          { event, key: null },
          { event: { _tag: "StateChanged", state: "working" }, key: null },
        ]),
        store.wake(row.id)
      );

    const todoInbox = (
      intent: "direct" | "todo" | "trigger",
      member: Member,
      id: AgentRunId,
      run: RunRow,
      draft: RunDraft
    ) => {
      if (
        intent === "trigger" ||
        member.agent !== undefined ||
        run.harness !== "capy" ||
        draft.targetId === null ||
        run.captain === null ||
        Option.isNone(todoContext)
      ) {
        return Effect.succeed({
          prompt: draft.prompt,
          delivered: Effect.void,
          notAccepted: Effect.void,
        });
      }
      const inbox = todoContext.value;
      return inbox
        .prepare(
          member,
          id,
          draft.connectionId,
          draft.targetId,
          run.captain.id,
          draft.prompt,
          intent === "todo" && draft.source._tag === "Object"
            ? draft.source.id
            : undefined
        )
        .pipe(
          Effect.map((prompt) => ({
            prompt,
            delivered: inbox.settle(member.organizationId, id, "delivered"),
            notAccepted: inbox.settle(
              member.organizationId,
              id,
              "not-accepted"
            ),
          }))
        );
    };

    const requireTodoDestination = (
      harness: HarnessId,
      targetId: string | undefined,
      captainId: string | undefined,
      captain: CaptainSnapshot | null
    ) =>
      harness === "capy" &&
      targetId !== undefined &&
      (captainId === undefined || captain !== null)
        ? Effect.void
        : Effect.fail(
            new AgentRejected({
              reason: "rejected",
              message: "That captain is not available in the selected project.",
            })
          );

    const launch = <E, R>(
      member: Member,
      draft: RunDraft,
      reserve: Effect.Effect<AgentRunId, R>,
      insert: (run: NewRun) => Effect.Effect<Option.Option<RunRow>, E>,
      intent: "direct" | "todo" | "trigger"
    ) =>
      Effect.gen(function* () {
        const { connection, client } = yield* connections.resolve(
          member,
          draft.connectionId
        );
        const route = yield* Effect.orElseFail(
          routeOf(connection.harness, accessKindOf(connection.access)),
          noRoute
        );
        const requester = yield* requesterOf(db, member);
        const title = titleFrom(draft.title?.trim() || draft.prompt);
        const target =
          connection.targets.find(
            (candidate) => candidate.id === draft.targetId
          ) ?? null;
        const model = resolveModel(connection.harness, draft.model);
        const captain = yield* captainOf(client, draft);
        if (intent === "todo") {
          yield* requireTodoDestination(
            connection.harness,
            target?.id,
            draft.captainId,
            captain
          );
        }
        return yield* startOnce({
          holdReservation: intent === "todo",
          reserve,
          insert: (id) =>
            insert({
              id,
              organizationId: member.organizationId,
              requesterUserId: member.userId,
              connectionId: connection.id,
              access: accessKindOf(connection.access),
              harness: connection.harness,
              model: model?.id ?? null,
              modelFallback: model?.fallbackFrom ?? null,
              title,
              target,
              captain,
              state: "queued",
              externalId: null,
              externalUrl: null,
              source: draft.source,
              bound: draft.bound,
              cursor: null,
            }),
          replay: (id) =>
            store.find(member, id).pipe(
              Effect.flatMap(
                Option.match({
                  onNone: () => Effect.die(new Error("run id collided")),
                  onSome: (existing) => Effect.succeed(viewOf(existing)),
                })
              )
            ),
          start: (row, id) =>
            Effect.gen(function* () {
              const { prompt, delivered, notAccepted } = yield* todoInbox(
                intent,
                member,
                id,
                row,
                draft
              );
              yield* store.append(row, [
                {
                  event: {
                    _tag: "UserMessage",
                    messageId: yield* makeId("arev"),
                    text: prompt,
                    images: draft.images,
                    by: requester.name,
                    via: "avazal",
                  },
                  key: "prompt",
                },
              ]);
              const external = yield* Effect.gen(function* () {
                const approval =
                  row.harness === "codex" &&
                  row.access === "key" &&
                  Option.isSome(approvalAccess)
                    ? yield* approvalAccess.value.provision(member, id)
                    : undefined;
                const secrets = yield* secretsFor(
                  member,
                  connection.harness,
                  draft.targetId
                );
                return yield* client.start({
                  requestId: id,
                  prompt,
                  images: draft.images ?? [],
                  title,
                  targetId: draft.targetId,
                  captainId: draft.captainId ?? null,
                  model: model?.id ?? null,
                  requester,
                  ...(approval === undefined
                    ? {}
                    : { instructions: approval.instructions }),
                  secrets: { ...secrets, ...approval?.env },
                });
              }).pipe(
                Effect.tapError((error) =>
                  error.startNotAccepted ? notAccepted : Effect.void
                ),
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
              yield* delivered;
              const attached = {
                ...row,
                externalId: external.id,
                externalUrl: external.url,
              };
              yield* Match.value(route.transport).pipe(
                Match.whenOr("stream", "poll", () => store.wake(id)),
                Match.when("push", () => store.stop(id)),
                Match.when("link", () => sessionLinks.expect(attached)),
                Match.exhaustive
              );
              if (connection.status === "broken") {
                yield* connections.mark(connection.id, "ok");
              }
              return viewOf(attached);
            }),
        });
      });

    const start = Effect.fn("RunControl.start")(function* (
      member: Member,
      draft: RunDraft
    ) {
      const id = yield* runIdFor(
        member.organizationId,
        draft.connectionId,
        draft.source
      );
      return yield* launch(
        member,
        draft,
        Effect.succeed(id),
        store.create,
        "direct"
      );
    });

    const startForTodo = Effect.fn("RunControl.startForTodo")(
      <E>(
        member: Member,
        draft: RunDraft,
        reserve: Effect.Effect<AgentRunId, E>
      ) => launch(member, draft, reserve, store.create, "todo")
    );

    const startForTrigger = Effect.fn("RunControl.startForTrigger")(
      (member: Member, draft: RunDraft, origin: RunOrigin) =>
        launch(
          member,
          draft,
          Effect.succeed(origin.runId),
          (run) => store.createWithin(run, origin.quota, origin.approvals),
          "trigger"
        )
    );

    const sent = (row: RunRow, messageId: string) =>
      Effect.map(
        store.events(row.organizationId, row.id, 0),
        Arr.some(
          ({ event }) =>
            event._tag === "UserMessage" && event.messageId === messageId
        )
      );

    const send = Effect.fn("RunControl.send")(function* (
      member: Member,
      runId: AgentRunId,
      message: FollowUp,
      messageId?: string
    ) {
      const { row, deliver, deliveries } = yield* live(member, runId);
      if (messageId !== undefined && (yield* sent(row, messageId))) {
        return;
      }
      const delivery = deliveries.includes(message.delivery)
        ? message.delivery
        : deliveries[0];
      yield* deliver({ ...message, delivery });
      const requester = yield* requesterOf(db, member);
      yield* record(row, {
        _tag: "UserMessage",
        messageId: messageId ?? (yield* makeId("arev")),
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
      const { row, deliver, deliveries } = yield* live(member, runId);
      const events = yield* store.events(row.organizationId, row.id, 0);
      const asked = events.find(
        ({ event }) =>
          event._tag === "Asked" && event.questionId === reply.questionId
      )?.event;
      const answered = events.some(
        ({ event }) =>
          event._tag === "Answered" && event.questionId === reply.questionId
      );
      if (asked?._tag !== "Asked" || asked.approval || answered) {
        return yield* questionClosed();
      }
      yield* deliver({
        text: reply.answer,
        delivery: deliveries[0],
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
      const stop = Option.flatMapNullable(
        yield* sessionOf(row),
        (client) => client.cancel
      );
      if (Option.isSome(stop) && row.externalId !== null) {
        yield* stop.value(row.externalId).pipe(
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
      startForTodo,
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
).pipe(Layer.provideMerge(SessionLinksLive));
