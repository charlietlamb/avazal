import type { FollowedThreadsImported } from "@avazal/schema/chat-followed-threads";
import type {
  ImportPlan,
  MessageImportBatch,
  MessageImported,
} from "@avazal/schema/chat-message-import";
import type {
  SidebarImported,
  SlackSidebarSnapshot,
} from "@avazal/schema/chat-sidebar-sections";
import { Context, Effect, Layer, Schema } from "effect";
import {
  ApiStatusError,
  type SlackApi,
  type SlackConnection,
  type SnapshotInput,
} from "./api";

const REJECTED_STATUS = 422;
export const UNAUTHORIZED_STATUS = 401;

export class ImportApiFailed extends Schema.TaggedError<ImportApiFailed>()(
  "ImportApiFailed",
  { path: Schema.String, status: Schema.Number }
) {}

export class ImportRejected extends Schema.TaggedError<ImportRejected>()(
  "ImportRejected",
  {}
) {}

export class ImportApi extends Context.Tag("@avazal/desktop/ImportApi")<
  ImportApi,
  {
    readonly connections: Effect.Effect<
      readonly SlackConnection[],
      ImportApiFailed
    >;
    readonly importBatch: (
      workspaceId: string,
      batch: MessageImportBatch
    ) => Effect.Effect<MessageImported, ImportApiFailed | ImportRejected>;
    readonly importThreads: (
      workspaceId: string,
      snapshot: SnapshotInput
    ) => Effect.Effect<FollowedThreadsImported, ImportApiFailed>;
    readonly importSidebar: (
      workspaceId: string,
      snapshot: typeof SlackSidebarSnapshot.Encoded
    ) => Effect.Effect<SidebarImported, ImportApiFailed>;
    readonly plan: (
      workspaceId: string
    ) => Effect.Effect<ImportPlan, ImportApiFailed>;
  }
>() {}

const apiCall = <A>(path: string, run: () => Promise<A>) =>
  Effect.tryPromise({
    try: run,
    catch: (error) =>
      new ImportApiFailed({
        path,
        status: error instanceof ApiStatusError ? error.status : 0,
      }),
  });

export const importApiLayer = (api: SlackApi) =>
  Layer.succeed(
    ImportApi,
    ImportApi.of({
      connections: apiCall("connections", () => api.slackConnections()),
      plan: (workspaceId) => apiCall("plan", () => api.importPlan(workspaceId)),
      importSidebar: (workspaceId, snapshot) =>
        apiCall("sidebar-import", () =>
          api.importSidebar(workspaceId, snapshot)
        ),
      importThreads: (workspaceId, snapshot) =>
        apiCall("followed-threads", () =>
          api.importThreads(workspaceId, snapshot)
        ),
      importBatch: (workspaceId, batch) =>
        apiCall("import", () => api.importMessages(workspaceId, batch)).pipe(
          Effect.catchIf(
            (error) => error.status === REJECTED_STATUS,
            () => Effect.fail(new ImportRejected())
          )
        ),
    })
  );
