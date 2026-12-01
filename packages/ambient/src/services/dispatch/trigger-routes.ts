import type { RunRow } from "@avazal/agents/repositories/run-rows";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { Billing } from "@avazal/billing/ports/billing";
import { viewerOf } from "@avazal/chat/repositories/db/viewer";
import { ChatDrafts } from "@avazal/chat/repositories/messages/chat-drafts";
import { Database } from "@avazal/db/client";
import { foldAll } from "@avazal/schema/agents/runs/fold";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { RouteDelivery } from "@avazal/schema/agents/runs/run";
import { emptyTranscript } from "@avazal/schema/agents/runs/transcript";
import {
  type ChatMessageRef,
  EffectRejected,
} from "@avazal/schema/ambient/effects";
import { stepKeys } from "@avazal/schema/ambient/step-keys";
import {
  type ListRoute,
  type ReportRoute,
  updatesItem,
} from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import {
  ConversationId,
  type ExternalId,
  toAccountId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import type { Member } from "@avazal/schema/principal";
import type { ObjectRef } from "@avazal/schema/refs/object-ref";
import {
  Array as Arr,
  Clock,
  Context,
  Effect,
  Layer,
  Option,
  Schema,
} from "effect";
import type { RouteRun } from "../../domain/jobs";
import {
  type Downgrade,
  type EffectiveRoute,
  listRowTitle,
  type RouteSnapshot,
  routesFor,
  runRoutes,
  settledEffects,
  snapshotPlaces,
} from "../../domain/triggers/routes";
import { ReceiptStore } from "../../repositories/receipt-store";
import { TriggerRosters } from "../../repositories/trigger-rosters";
import { TriggerStore } from "../../repositories/trigger-store";
import { AmbientEffects } from "../ambient-effects";
import { type DmBlock, NoticeDelivery } from "../notices/deliver-notice";
import { AmbientNotices } from "../notices/notices";

export class TriggerRoutes extends Context.Tag("@avazal/ambient/TriggerRoutes")<
  TriggerRoutes,
  { readonly route: (job: RouteRun) => Effect.Effect<void> }
>() {}

type DraftRoute = Extract<ReportRoute, { readonly _tag: "Channel" | "Thread" }>;

interface DraftPlace {
  readonly conversationId: ConversationId;
  readonly threadRootId: ExternalId | null;
}

const decodeReads = Schema.decodeUnknownOption(
  Schema.NullOr(Schema.Array(ConversationId))
);

const snapshotOf = (run: RunRow): Option.Option<RouteSnapshot> =>
  Option.map(
    Option.all({
      routes: runRoutes(run.routes),
      reads: Option.orElseSome(decodeReads(run.reads), () => null),
    }),
    ({ routes, reads }) => ({
      routes,
      reads,
      source:
        run.source._tag === "ChatThread" ? run.source.conversationId : null,
    })
  );

const sourceOf = (run: RunRow): ChatMessageRef | undefined =>
  run.source._tag === "ChatThread"
    ? {
        conversationId: run.source.conversationId,
        messageId: run.source.messageId ?? run.source.threadRootId,
      }
    : undefined;

const skipped = (message: string, reason: string) =>
  Effect.logInfo(message).pipe(Effect.annotateLogs({ reason }));

const DROPPED: Readonly<Record<Downgrade["_tag"], string>> = {
  HiddenRead: "The run read a channel that this destination can't see.",
  UnknownPlace: "Avazal doesn't know that channel yet.",
  SharedNeedsAvazal: "Shared channels need the Avazal agent to post.",
  SharedList: "Lists in shared channels can't be written to.",
  NoThread: "There was no thread to reply in.",
  NoItem: "The message wasn't about an open task in that list.",
};

const IN_APP_ONLY: Readonly<Record<DmBlock, string>> = {
  dm_off:
    "Your Slack DMs for agent updates are off, so it’s in your Avazal notifications.",
  no_slack: "No Slack account is linked, so it’s in your Avazal notifications.",
};

const recorded = (
  route: RouteDelivery["route"],
  reason: string | null,
  ok = reason === null
) =>
  Effect.map(Clock.currentTimeMillis, (ms) =>
    Option.some<RouteDelivery>({ route, ok, reason, at: new Date(ms) })
  );

const missed = (route: RouteDelivery["route"], reason: string) =>
  skipped("route skipped", reason).pipe(
    Effect.annotateLogs({ route }),
    Effect.zipRight(recorded(route, reason))
  );

const placed = (route: RouteDelivery["route"]) =>
  Effect.flatMap(() => recorded(route, null));

export const TriggerRoutesLive = Layer.effect(
  TriggerRoutes,
  Effect.gen(function* () {
    const db = yield* Database;
    const runs = yield* RunStore;
    const triggers = yield* TriggerStore;
    const rosters = yield* TriggerRosters;
    const billing = yield* Billing;
    const drafts = yield* ChatDrafts;
    const effects = yield* AmbientEffects;
    const notices = yield* AmbientNotices;
    const delivery = yield* NoticeDelivery;
    const receipts = yield* ReceiptStore;

    const reportOf = (run: RunRow) =>
      Effect.map(
        runs.events(run.organizationId, run.id, 0),
        (events) =>
          foldAll(emptyTranscript, events).parts.findLast(
            (part) => part._tag === "Report"
          )?.summary ?? ""
      );

    const offered = (
      owner: Member,
      triggerId: TriggerId,
      { conversationId, threadRootId }: DraftPlace,
      report: string
    ) =>
      Effect.gen(function* () {
        const viewer = yield* Effect.promise(() =>
          viewerOf(db, owner, conversationId)
        );
        if (viewer === undefined) {
          return yield* new EffectRejected({
            message: "The owner isn't in that channel.",
          });
        }
        const placed = yield* drafts.offer(
          {
            accountId: toAccountId(viewer.accountId),
            organizationId: owner.organizationId,
            workspaceId: toWorkspaceId(viewer.workspace.id),
          },
          { content: plainRichText(report), conversationId, threadRootId }
        );
        const subject: ObjectRef = {
          _tag: "Avazal",
          id: conversationId,
          message: null,
          thread: threadRootId,
        };
        return {
          effect: {
            _tag: "Notify" as const,
            subject,
            who: owner.memberId,
            template: "draft_ready" as const,
            triggerId,
            draftState: placed ? ("placed" as const) : ("exists" as const),
          },
          recipientId: owner.userId,
          target: subject,
        };
      });

    const draftIn = (
      owner: Member,
      run: RunRow,
      triggerId: TriggerId,
      route: DraftRoute["_tag"],
      place: DraftPlace,
      report: string
    ) => {
      const runId = run.id as AgentRunId;
      return notices
        .send(
          owner,
          {
            runId,
            stepKey:
              route === "Thread"
                ? stepKeys.threadDraft(runId)
                : stepKeys.channelDraft(runId, place.conversationId),
          },
          offered(owner, triggerId, place, report)
        )
        .pipe(
          placed(route),
          Effect.catchTags({
            EffectRejected: ({ message }) => missed(route, message),
            BudgetExceeded: ({ message }) => missed(route, message),
            JobQueueError: Effect.die,
          }),
          Effect.annotateLogs({ conversationId: place.conversationId })
        );
    };

    const threadDraft = (
      owner: Member,
      run: RunRow,
      triggerId: TriggerId,
      report: string
    ) =>
      run.source._tag === "ChatThread"
        ? draftIn(
            owner,
            run,
            triggerId,
            "Thread",
            {
              conversationId: run.source.conversationId,
              threadRootId: run.source.threadRootId,
            },
            report
          )
        : missed("Thread", DROPPED.NoThread);

    const ownerDm = (owner: Member, run: RunRow, triggerId: TriggerId) => {
      const runId = run.id as AgentRunId;
      const subject: ObjectRef = {
        _tag: "Avazal",
        id: runId,
        message: null,
        thread: null,
      };
      return notices
        .send(
          owner,
          { runId, stepKey: stepKeys.ownerDm(runId) },
          Effect.succeed({
            effect: {
              _tag: "Notify" as const,
              subject,
              who: owner.memberId,
              template: "agent_report" as const,
              triggerId,
              outcome: "finished" as const,
            },
            recipientId: owner.userId,
            target: subject,
          })
        )
        .pipe(
          Effect.zipRight(delivery.blocked(owner, "agent_report")),
          Effect.flatMap((block) =>
            recorded(
              "Me",
              Option.getOrNull(Option.map(block, (why) => IN_APP_ONLY[why])),
              true
            )
          ),
          Effect.catchTags({
            BudgetExceeded: ({ message }) => missed("Me", message),
            JobQueueError: Effect.die,
          })
        );
    };

    const listRow = (
      owner: Member,
      run: RunRow,
      { conversationId, listId }: ListRoute,
      report: string
    ) => {
      const source = sourceOf(run);
      return effects
        .createTask(
          owner,
          {
            conversationId,
            listId,
            title: listRowTitle(report),
            ...(source === undefined ? {} : { source }),
          },
          {
            runId: run.id as AgentRunId,
            stepKey: stepKeys.listRow(run.id as AgentRunId, listId),
          }
        )
        .pipe(
          placed("List"),
          Effect.catchTag("EffectRejected", ({ message }) =>
            missed("List", message)
          ),
          Effect.annotateLogs({ conversationId, listId })
        );
    };

    const itemUpdate = (run: RunRow, { conversationId, listId }: ListRoute) =>
      Effect.gen(function* () {
        const made = yield* receipts.ofRun(
          run.organizationId,
          run.id as AgentRunId
        );
        const changes = made.flatMap(({ id, effect }) =>
          effect._tag === "UpdateTask" &&
          effect.conversationId === conversationId &&
          effect.listId === listId
            ? [{ receiptId: id, summary: effect.summary }]
            : []
        );
        const delivery = yield* recorded("List", null);
        return Arr.isNonEmptyReadonlyArray(changes)
          ? Option.map(delivery, (found) => ({ ...found, changes }))
          : delivery;
      }).pipe(Effect.annotateLogs({ conversationId, listId }));

    const dropped = (routes: readonly EffectiveRoute[]) =>
      Effect.forEach(
        routes.filter(({ effect }) => effect === "dropped"),
        ({ route, reason }) =>
          missed(
            route._tag,
            reason === null ? "This route was dropped." : DROPPED[reason._tag]
          )
      );

    const deliver = (
      owner: Member,
      run: RunRow,
      triggerId: TriggerId,
      snapshot: RouteSnapshot
    ) =>
      Effect.gen(function* () {
        const report = yield* reportOf(run);
        const effective = settledEffects(
          snapshot,
          yield* rosters.load(run.organizationId, snapshotPlaces(snapshot))
        );
        const skippedRoutes = yield* dropped(effective);
        const attempted = yield* Effect.forEach(
          routesFor(effective, report),
          (route) => {
            switch (route._tag) {
              case "Channel":
                return draftIn(
                  owner,
                  run,
                  triggerId,
                  "Channel",
                  { conversationId: route.conversationId, threadRootId: null },
                  report
                );
              case "Thread":
                return threadDraft(owner, run, triggerId, report);
              case "List":
                return updatesItem(route)
                  ? itemUpdate(run, route)
                  : listRow(owner, run, route, report);
              case "Me":
                return ownerDm(owner, run, triggerId);
              default:
                return Effect.succeedNone;
            }
          }
        );
        yield* runs.recordDeliveries(
          run.id,
          Arr.getSomes([...skippedRoutes, ...attempted])
        );
      });

    const route = ({ organizationId, runId }: RouteRun) =>
      Effect.gen(function* () {
        const row = yield* runs.row(runId);
        if (Option.isNone(row) || row.value.organizationId !== organizationId) {
          return yield* skipped("routes skipped", "no run");
        }
        const run = row.value;
        const snapshot = snapshotOf(run);
        if (run.triggerId === null || Option.isNone(snapshot)) {
          return yield* skipped("routes skipped", "no routes snapshot");
        }
        const triggerId = run.triggerId as TriggerId;
        const stored = yield* triggers.load(triggerId);
        const owner = Option.flatMap(stored, ({ owner: found }) => found);
        if (
          Option.isNone(owner) ||
          owner.value.userId !== run.requesterUserId
        ) {
          return yield* skipped("routes skipped", "owner changed");
        }
        if (
          !(yield* billing.entitled(
            { id: organizationId, entityId: owner.value.userId },
            "triggers"
          ))
        ) {
          return yield* skipped("routes skipped", "triggers off");
        }
        yield* deliver(owner.value, run, triggerId, snapshot.value);
      }).pipe(
        Effect.annotateLogs({ runId }),
        Effect.withSpan("TriggerRoutes.route", { attributes: { runId } })
      );

    return TriggerRoutes.of({ route });
  })
);
