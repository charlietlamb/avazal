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
import { makeSlackSync } from "./sync";
import type { SlackView } from "./view";
import { readFollowedThreads } from "./web-api";

const THREADS_INTERVAL_MS = 15 * 60 * 1000;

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

  const threads = Promise.all([api, runtime]).then(([ready, slackRuntime]) =>
    makeSlackSync({
      api: ready,
      read: (teamId) => slackRuntime.runPromise(readFollowedThreads(teamId)),
      minIntervalMs: THREADS_INTERVAL_MS,
    })
  );

  const syncThreads = (force: boolean) =>
    threads
      .then((sync) => sync.sync(force))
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
    threadsIntervalMs: THREADS_INTERVAL_MS,
    syncThreads,
    sync: (force: boolean) => {
      syncThreads(force);
      withImport((slack) => slack.refresh(force));
    },
    importHistory: (request: SlackHistoryRequest) =>
      withImport((slack) => slack.focus({ _tag: "History", ...request })),
    importThread: (request: SlackThreadRequest) =>
      withImport((slack) => slack.focus({ _tag: "Thread", ...request })),
    requestStatus: publish,
    turnOffFullSync: async (ref: SlackWorkspaceRef) => {
      fullSync.turnOff(ref);
      publish();
      const connections = await api
        .then((ready) => ready.slackConnections())
        .catch(() => []);
      if (
        connections.every((connection) => fullSync.offTeam(connection.teamId))
      ) {
        await view.clear();
      }
    },
    turnOnFullSync: (teamId: string) => {
      fullSync.turnOn(teamId);
      publish();
    },
    dispose: () =>
      runtime.then((ready) => ready.dispose()).catch(() => undefined),
  };
};
