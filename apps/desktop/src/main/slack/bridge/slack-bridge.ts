import {
  SlackFailure,
  SlackNotDone,
  SlackUnconfirmed,
} from "@avazal/schema/desktop/slack/slack-failure";
import {
  resultOf,
  type SlackRequest,
} from "@avazal/schema/desktop/slack/slack-request";
import { Context, Effect, type Exit, Layer, Schema } from "effect";
import { ImportApi } from "../import/import-api";
import { SlackSnapshotSync } from "../import/sync/snapshot-sync";
import { sessionTeam } from "../session/session-team";
import { failureOf, type SlackWebError } from "../transport/slack-errors";
import { SlackWeb } from "../transport/web-api";
import type { SlackHandler } from "./slack-handler";
import { slackHandlers } from "./slack-handlers";

const isSlackFailure = Schema.is(SlackFailure);

const asFailure = (error: SlackFailure | SlackWebError): SlackFailure => {
  if (isSlackFailure(error)) {
    return error;
  }
  const { definite, reason } = failureOf(error);
  return definite
    ? new SlackNotDone({ reason })
    : new SlackUnconfirmed({ reason });
};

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

export const SlackBridgeLive = Layer.effect(
  SlackBridge,
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const api = yield* ImportApi;
    const snapshots = yield* SlackSnapshotSync;

    const execute = <R extends SlackRequest>(request: R) => {
      const handler = slackHandlers[request._tag] as unknown as SlackHandler<R>;
      return sessionTeam(web, api, request.workspaceId).pipe(
        Effect.mapError((reason) => new SlackNotDone({ reason })),
        Effect.flatMap((teamId) =>
          handler.run(teamId, request).pipe(Effect.mapError(asFailure))
        ),
        Effect.provideService(SlackWeb, web),
        Effect.tap(() =>
          handler.resync ? Effect.asVoid(snapshots.syncNow) : Effect.void
        ),
        Effect.tapBoth({
          onFailure: (failure) =>
            Effect.annotateCurrentSpan({ outcome: failure._tag }),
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
