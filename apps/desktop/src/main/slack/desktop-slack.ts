import type {
  SlackHistoryRequest,
  SlackImportStatuses,
  SlackThreadRequest,
} from "@avazal/schema/desktop";
import { Effect, Stream } from "effect";
import type { SlackApi } from "./api";
import { SlackImport } from "./import";
import { makeSlackRuntime } from "./runtime";
import { makeSlackSync } from "./sync";
import type { SlackView } from "./view";
import { readFollowedThreads } from "./web-api";

const THREADS_INTERVAL_MS = 15 * 60 * 1000;

type SlackImportShape = typeof SlackImport.Service;

export const makeDesktopSlack = ({
  view,
  api,
  emit,
}: {
  readonly view: SlackView;
  readonly api: Promise<SlackApi>;
  readonly emit: (statuses: SlackImportStatuses) => void;
}) => {
  const runtime = api.then((ready) => makeSlackRuntime(view, ready));
  let statuses: SlackImportStatuses = [];

  const withImport = (use: (slack: SlackImportShape) => Effect.Effect<void>) =>
    runtime
      .then((ready) => ready.runPromise(Effect.flatMap(SlackImport, use)))
      .catch(() => undefined);

  runtime.then((ready) =>
    ready.runFork(
      Effect.flatMap(SlackImport, (slack) =>
        Stream.runForEach(slack.statuses, (current) =>
          Effect.sync(() => {
            statuses = [...current].map(([workspaceId, status]) => ({
              workspaceId,
              status,
            }));
            emit(statuses);
          })
        )
      )
    )
  );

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

  return {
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
    requestStatus: () => emit(statuses),
    dispose: () => runtime.then((ready) => ready.dispose()),
  };
};
