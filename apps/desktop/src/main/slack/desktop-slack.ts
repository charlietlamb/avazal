import type {
  SlackHistoryRequest,
  SlackImportStatuses,
  SlackThreadRequest,
  SlackTypingRequest,
  SlackWorkspaceRef,
} from "@avazal/schema/desktop/desktop";
import type {
  SlackActionOutcome,
  SlackActionRequest,
} from "@avazal/schema/desktop/slack-actions";
import type {
  SlackListCommentsOutcome,
  SlackListCommentsRequest,
} from "@avazal/schema/desktop/slack-list-comments";
import type {
  SlackListViewOutcome,
  SlackListViewWrite,
} from "@avazal/schema/desktop/slack-list-views";
import type {
  SlackSendOutcome,
  SlackSendRequest,
} from "@avazal/schema/desktop/slack-send";
import { Cause, Effect, type Layer, type ManagedRuntime, Stream } from "effect";
import type { ApiResult } from "../protocol";
import { SlackImport } from "./import/import";
import { ImportApi } from "./import/import-api";
import { gateFullSync } from "./import/sync/full-sync-gate";
import type { FullSyncSwitch } from "./import/sync/full-sync-switch";
import { SlackSnapshotSync } from "./import/sync/snapshot-sync";
import { SlackLive } from "./live/slack-live";
import { makeSlackRuntime } from "./runtime";
import { slackResetFor } from "./session/session-reset";
import type { SlackView } from "./view";
import { SlackActions } from "./views/slack-actions";
import { SlackListComments } from "./views/slack-list-comments";
import { SlackListViews } from "./views/slack-list-views";
import { SlackSend } from "./views/slack-send";

type SlackImportShape = typeof SlackImport.Service;
type SlackRuntime = ReturnType<typeof makeSlackRuntime>;
type SlackServices = ManagedRuntime.ManagedRuntime.Context<SlackRuntime>;

export const makeDesktopSlack = ({
  view,
  api,
  emit,
  fullSync,
}: {
  readonly view: SlackView;
  readonly api: Promise<Layer.Layer<ImportApi>>;
  readonly emit: (statuses: SlackImportStatuses) => void;
  readonly fullSync: FullSyncSwitch;
}) => {
  const runtime = api.then((layer) =>
    makeSlackRuntime(gateFullSync(view, fullSync), layer)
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

  const NOT_READY_COMMENTS: SlackListCommentsOutcome = {
    _tag: "NotRead",
    reason: "Slack on this device is not ready",
  };

  const NO_RUNTIME: SlackSendOutcome = {
    _tag: "NotSent",
    reason: "Slack on this device is not ready",
  };

  const answer = <A>(
    effect: Effect.Effect<A, never, SlackServices>,
    unavailable: A
  ) =>
    Effect.runPromise(
      Effect.flatMap(ready, (slackRuntime) =>
        Effect.tryPromise(() => slackRuntime.runPromise(effect))
      ).pipe(Effect.orElseSucceed(() => unavailable))
    );

  const send = (request: SlackSendRequest) =>
    answer(
      Effect.flatMap(SlackSend, (sender) => sender.send(request)),
      NO_RUNTIME
    );

  const NOT_READY: SlackActionOutcome = {
    _tag: "NotDone",
    reason: NO_RUNTIME.reason,
  };

  const action = (request: SlackActionRequest) =>
    answer(
      Effect.flatMap(SlackActions, (actions) => actions.run(request)),
      NOT_READY
    );

  const readListComments = (request: SlackListCommentsRequest) =>
    answer(
      Effect.flatMap(SlackListComments, (comments) => comments.read(request)),
      NOT_READY_COMMENTS
    );

  const NOT_READY_VIEW: SlackListViewOutcome = {
    _tag: "NotSaved",
    reason: NO_RUNTIME.reason,
  };

  const writeListView = (request: SlackListViewWrite) =>
    answer(
      Effect.flatMap(SlackListViews, (views) => views.write(request)),
      NOT_READY_VIEW
    );

  const withImport = (use: (slack: SlackImportShape) => Effect.Effect<void>) =>
    run(Effect.flatMap(SlackImport, use));

  run(
    Effect.flatMap(SlackImport, (slack) =>
      Stream.runForEach(slack.statuses, (current) =>
        Effect.sync(() => {
          statuses = [...current].map(([workspaceId, status]) => ({
            workspaceId,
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
    send,
    action,
    readListComments,
    writeListView,
    typing: (request: SlackTypingRequest) =>
      withLive((live) => live.typing(request)),
    importHistory: (request: SlackHistoryRequest) =>
      withImport((slack) => slack.focus({ _tag: "History", ...request })),
    importThread: (request: SlackThreadRequest) =>
      withImport((slack) => slack.focus({ _tag: "Thread", ...request })),
    requestStatus: publish,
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
