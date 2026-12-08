import { DISPOSABLE_SLACK_LIST } from "@avazal/schema/api/chat/slack-column-checks";
import { ChatWorkspaceWireId } from "@avazal/schema/chat/ids";
import type {
  SlackHistoryRequest,
  SlackImportStatuses,
  SlackThreadRequest,
  SlackTypingRequest,
  SlackWorkspaceRef,
} from "@avazal/schema/desktop/desktop";
import type { SlackEphemeralEvent } from "@avazal/schema/desktop/slack/slack-command-requests";
import type { SlackRequest } from "@avazal/schema/desktop/slack/slack-request";
import {
  Cause,
  Effect,
  Exit,
  type Layer,
  type ManagedRuntime,
  Stream,
} from "effect";
import type { ApiResult } from "../protocol";
import {
  NOT_READY,
  SlackBridge,
  serializeOutcome,
} from "./bridge/slack-bridge";
import { runColumnChecks } from "./checks/column-checks";
import { saveColumnChecks } from "./checks/column-checks-report";
import { SlackImport } from "./import/import";
import { ImportApi } from "./import/import-api";
import { gateFullSync } from "./import/sync/full-sync-gate";
import type { FullSyncSwitch } from "./import/sync/full-sync-switch";
import { SlackSnapshotSync } from "./import/sync/snapshot-sync";
import { SlackLive } from "./live/slack-live";
import { makeSlackRuntime } from "./runtime";
import { slackResetFor } from "./session/session-reset";
import type { SlackView } from "./view";

type SlackImportShape = typeof SlackImport.Service;
type SlackRuntime = ReturnType<typeof makeSlackRuntime>;
type SlackServices = ManagedRuntime.ManagedRuntime.Context<SlackRuntime>;

export const makeDesktopSlack = ({
  view,
  api,
  emit,
  emitEphemeral,
  fullSync,
}: {
  readonly view: SlackView;
  readonly api: Promise<Layer.Layer<ImportApi>>;
  readonly emit: (statuses: SlackImportStatuses) => void;
  readonly emitEphemeral: (event: SlackEphemeralEvent) => void;
  readonly fullSync: FullSyncSwitch;
}) => {
  const runtime = api.then((layer) =>
    makeSlackRuntime(gateFullSync(view, fullSync), layer, emitEphemeral)
  );
  let statuses: SlackImportStatuses = [];

  const ready = Effect.tryPromise(() => runtime);

  const settle = <E>(effect: Effect.Effect<unknown, E>) =>
    Effect.runPromise(
      effect.pipe(
        Effect.asVoid,
        Effect.catchAllCause((cause) =>
          Cause.isInterruptedOnly(cause)
            ? Effect.void
            : Effect.logError("slack desktop task failed", cause)
        )
      )
    );

  const run = <E>(effect: Effect.Effect<unknown, E, SlackServices>) =>
    settle(
      Effect.flatMap(ready, (slackRuntime) =>
        Effect.flatten(
          Effect.promise(() => slackRuntime.runPromiseExit(effect))
        )
      )
    );

  const publish = () => {
    const off = new Set(fullSync.offWorkspaces());
    emit([
      ...statuses.filter((entry) => !off.has(entry.workspaceId)),
      ...[...off].map((workspaceId) => ({
        workspaceId,
        status: "off" as const,
      })),
    ]);
  };

  const request = (slackRequest: SlackRequest) =>
    Effect.runPromise(
      Effect.flatMap(ready, (slackRuntime) =>
        Effect.tryPromise(() =>
          slackRuntime.runPromise(
            Effect.flatMap(SlackBridge, (bridge) => bridge.serve(slackRequest))
          )
        )
      ).pipe(
        Effect.orElse(() =>
          serializeOutcome(slackRequest, Exit.fail(NOT_READY))
        )
      )
    );

  const withImport = (use: (slack: SlackImportShape) => Effect.Effect<void>) =>
    run(Effect.flatMap(SlackImport, use));

  run(
    Effect.flatMap(SlackImport, (slack) =>
      Stream.runForEach(slack.statuses, (current) =>
        Effect.sync(() => {
          statuses = [...current].map(([workspaceId, status]) => ({
            workspaceId: ChatWorkspaceWireId.make(workspaceId),
            status,
          }));
          publish();
        })
      )
    )
  );

  const syncSnapshots = () =>
    run(Effect.flatMap(SlackSnapshotSync, (sync) => sync.syncNow));

  const withLive = (
    use: (live: typeof SlackLive.Service) => Effect.Effect<void>
  ) => run(Effect.flatMap(SlackLive, use));

  const clearView = Effect.zipRight(
    Effect.flatMap(SlackLive, (live) => live.disconnectAll),
    Effect.tryPromise(() => view.clear())
  );

  const forgetIfNoSlack = () =>
    run(
      Effect.flatMap(ImportApi, (importApi) => importApi.connections).pipe(
        Effect.flatMap((connections) =>
          connections.length === 0 ? clearView : Effect.void
        )
      )
    );

  const onApiResult = (result: ApiResult) => {
    const reset = slackResetFor(result);
    if (reset === "signed_out") {
      run(clearView);
    } else if (reset === "account_removed") {
      forgetIfNoSlack();
    }
  };

  return {
    onApiResult,
    sync: (force: boolean) => {
      syncSnapshots();
      withImport((slack) => slack.refresh(force));
      withLive((live) => live.connect);
    },
    request,
    typing: (request: SlackTypingRequest) =>
      withLive((live) => live.typing(request)),
    importHistory: (request: SlackHistoryRequest) =>
      withImport((slack) => slack.focus({ _tag: "History", ...request })),
    importThread: (request: SlackThreadRequest) =>
      withImport((slack) => slack.focus({ _tag: "Thread", ...request })),
    requestStatus: publish,
    checkColumns: (dir: string, appVersion: string) =>
      Effect.runPromise(
        Effect.flatMap(ready, (slackRuntime) =>
          Effect.tryPromise(() =>
            slackRuntime.runPromise(
              runColumnChecks(DISPOSABLE_SLACK_LIST, appVersion)
            )
          )
        ).pipe(Effect.flatMap((report) => saveColumnChecks(dir, report)))
      ),
    turnOffFullSync: (ref: SlackWorkspaceRef) => {
      fullSync.turnOff(ref);
      withLive((live) => live.disconnect(ref.teamId));
      publish();
    },
    turnOnFullSync: (teamId: string) => {
      fullSync.turnOn(teamId);
      publish();
    },
    dispose: () =>
      settle(
        Effect.flatMap(ready, (slackRuntime) =>
          Effect.promise(() => slackRuntime.dispose())
        )
      ),
  };
};
