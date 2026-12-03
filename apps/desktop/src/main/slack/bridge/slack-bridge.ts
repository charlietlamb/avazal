import { randomUUID } from "node:crypto";
import { toWorkspaceId } from "@avazal/schema/chat/ids";
import {
  SlackFailure,
  SlackNotDone,
} from "@avazal/schema/desktop/slack/slack-failure";
import {
  resultOf,
  type SlackRequest,
} from "@avazal/schema/desktop/slack/slack-request";
import {
  Context,
  Duration,
  Effect,
  type Exit,
  Layer,
  Schedule,
  Schema,
} from "effect";
import { ImportApi } from "../import/import-api";
import { SlackSnapshotSync } from "../import/sync/snapshot-sync";
import { sessionTeam } from "../session/session-team";
import { type SlackWebError, toSlackFailure } from "../transport/slack-errors";
import { syncErrorReason } from "../transport/sync-error";
import { SlackWeb } from "../transport/web-api";
import type { SlackHandler } from "./slack-handler";
import { slackHandlers } from "./slack-handlers";

const isSlackFailure = Schema.is(SlackFailure);

const CONNECTIONS_REFRESH = Duration.minutes(5);

const asFailure = (error: SlackFailure | SlackWebError): SlackFailure =>
  isSlackFailure(error) ? error : toSlackFailure(error);

export const NOT_READY = new SlackNotDone({
  reason: "Slack on this device is not ready",
});

/* Encodes the exit so it crosses IPC; the web side decodes it against the same request. */
export const serializeOutcome = (
  request: SlackRequest,
  exit: Exit.Exit<unknown, SlackFailure>
) => Effect.orDie(Schema.serializeExit(resultOf(request), exit));

export class SlackBridge extends Context.Tag("@avazal/desktop/SlackBridge")<
  SlackBridge,
  {
    readonly execute: <R extends SlackRequest>(
      request: R
    ) => Effect.Effect<Schema.WithResult.Success<R>, SlackFailure>;
    readonly serve: (request: SlackRequest) => Effect.Effect<unknown>;
  }
>() {}

export const SlackBridgeLive = Layer.scoped(
  SlackBridge,
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const api = yield* ImportApi;
    const snapshots = yield* SlackSnapshotSync;
    const [current, refresh] = yield* Effect.cachedInvalidateWithTTL(
      api.connections,
      Duration.infinity
    );
    const connections = { current, refresh };
    yield* Effect.forkScoped(
      Effect.repeat(
        Effect.ignore(Effect.zipRight(refresh, current)),
        Schedule.spaced(CONNECTIONS_REFRESH)
      )
    );

    const execute = <R extends SlackRequest>(request: R) => {
      const handler = slackHandlers[request._tag] as unknown as SlackHandler<R>;
      return sessionTeam(web, connections, request.workspaceId).pipe(
        Effect.mapError((reason) => new SlackNotDone({ reason })),
        Effect.flatMap((teamId) =>
          handler.run(teamId, request).pipe(Effect.mapError(asFailure))
        ),
        Effect.provideService(SlackWeb, web),
        Effect.tap(() =>
          request._tag === "SetFollowing"
            ? api
                .readMarked({
                  workspaceId: toWorkspaceId(request.workspaceId),
                  event: {
                    type: request.following
                      ? "thread_subscribed"
                      : "thread_unsubscribed",
                    subscription: {
                      channel: request.conversationId,
                      thread_ts: request.rootId,
                    },
                    relay_id: randomUUID(),
                  },
                })
                .pipe(
                  Effect.catchAll((error) =>
                    Effect.logWarning(
                      "Slack thread follow change not relayed"
                    ).pipe(
                      Effect.annotateLogs({
                        workspaceId: request.workspaceId,
                        conversationId: request.conversationId,
                        rootId: request.rootId,
                        following: request.following,
                        reason: syncErrorReason(error),
                      })
                    )
                  )
                )
            : Effect.void
        ),
        Effect.tap(() =>
          handler.resync ? Effect.asVoid(snapshots.syncNow) : Effect.void
        ),
        Effect.tapBoth({
          onFailure: (failure) =>
            Effect.annotateCurrentSpan({
              outcome: failure._tag,
              reason: failure.reason,
              method: failure.method,
            }),
          onSuccess: () => Effect.annotateCurrentSpan({ outcome: "Done" }),
        }),
        Effect.withSpan("SlackBridge.execute", {
          attributes: {
            request: request._tag,
            workspaceId: request.workspaceId,
          },
        })
      );
    };

    const serve = (request: SlackRequest) =>
      Effect.flatMap(Effect.exit(execute(request)), (exit) =>
        serializeOutcome(request, exit)
      );

    return SlackBridge.of({ execute, serve });
  })
);
