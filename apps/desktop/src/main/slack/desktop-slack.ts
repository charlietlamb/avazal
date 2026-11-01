import type {
  SlackHistoryRequest,
  SlackImportStatuses,
  SlackThreadRequest,
  SlackWorkspaceRef,
} from "@avazal/schema/desktop";
import { Effect, Stream } from "effect";
import type { ApiResult } from "../protocol";
import type { SlackApi } from "./api";
import type { FullSyncSwitch } from "./full-sync-switch";
import { SlackImport } from "./import";
import { makeSlackRuntime } from "./runtime";
import { slackResetFor } from "./session-reset";
import { SlackSnapshotSync } from "./snapshot-sync";
import type { SlackView } from "./view";

type SlackImportShape = typeof SlackImport.Service;

const NO_TOKEN = Promise.resolve(null);

export const makeDesktopSlack = ({
  view,
  api,
  emit,
  fullSync,
}: {
  readonly view: SlackView;
  readonly api: Promise<SlackApi>;
  readonly emit: (statuses: SlackImportStatuses) => void;
  readonly fullSync: FullSyncSwitch;
}) => {
  const gated: SlackView = {
    ...view,
    token: (teamId) =>
      fullSync.offTeam(teamId) ? NO_TOKEN : view.token(teamId),
    refresh: (teamId) =>
      fullSync.offTeam(teamId) ? NO_TOKEN : view.refresh(teamId),
  };
  const runtime = api.then((ready) => makeSlackRuntime(gated, ready));
  let statuses: SlackImportStatuses = [];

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

  const withImport = (use: (slack: SlackImportShape) => Effect.Effect<void>) =>
    runtime
      .then((ready) => ready.runPromise(Effect.flatMap(SlackImport, use)))
      .catch(() => undefined);

  runtime
    .then((ready) =>
      ready.runFork(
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
      )
    )
    .catch(() => undefined);

  const syncSnapshots = () =>
    runtime
      .then((ready) =>
        ready.runPromise(
          Effect.flatMap(SlackSnapshotSync, (sync) => sync.syncNow)
        )
      )
      .then(() => undefined)
      .catch(() => undefined);

  const forgetIfNoSlack = () =>
    api
      .then((ready) => ready.slackConnections())
      .then((connections) =>
        connections.length === 0 ? view.clear() : undefined
      )
      .catch(() => undefined);

  const onApiResult = (result: ApiResult) => {
    const reset = slackResetFor(result);
    if (reset === "signed_out") {
      view.clear().catch(() => undefined);
    } else if (reset === "account_removed") {
      forgetIfNoSlack();
    }
  };

  return {
    onApiResult,
    syncSnapshots,
    sync: (force: boolean) => {
      syncSnapshots();
      withImport((slack) => slack.refresh(force));
    },
    importHistory: (request: SlackHistoryRequest) =>
      withImport((slack) => slack.focus({ _tag: "History", ...request })),
    importThread: (request: SlackThreadRequest) =>
      withImport((slack) => slack.focus({ _tag: "Thread", ...request })),
    requestStatus: publish,
    turnOffFullSync: (ref: SlackWorkspaceRef) => {
      fullSync.turnOff(ref);
      publish();
    },
    turnOnFullSync: (teamId: string) => {
      fullSync.turnOn(teamId);
      publish();
    },
    dispose: () =>
      runtime.then((ready) => ready.dispose()).catch(() => undefined),
  };
};
