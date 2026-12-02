import {
  SlackColumnCheckRun,
  SlackOAuthCheck,
} from "@avazal/schema/api/chat/slack-column-checks";
import {
  SlackAgentStatusSeen,
  SlackReadMarked,
  SlackTypingSeen,
} from "@avazal/schema/chat/api/realtime";
import {
  activeSlackConnections,
  type SlackConnectionRef,
} from "@avazal/schema/chat/connections/connection-ref";
import {
  ImportPlan,
  MessageImportBatch,
  MessageImported,
} from "@avazal/schema/chat/messages/import";
import {
  SlackDraftsImported,
  SlackDraftsSnapshot,
} from "@avazal/schema/chat/messages/slack-drafts";
import {
  SlackSavedImported,
  SlackSavedSnapshot,
} from "@avazal/schema/chat/messages/slack-saved";
import {
  FollowedThreadsImported,
  FollowedThreadsSnapshot,
} from "@avazal/schema/chat/sidebar/followed-threads";
import {
  SidebarImported,
  SlackSidebarSnapshot,
} from "@avazal/schema/chat/sidebar/sections";
import { Context, Effect, Layer, Schema } from "effect";
import { net } from "electron";
import { absorbCookies, apiHeaders } from "../../auth/api-session";
import type { CookieJar } from "../../auth/cookie-jar";
import {
  type ImportApiError,
  ImportApiFailed,
  ImportApiMalformed,
  ImportRejected,
} from "./import-api-errors";

const REJECTED_STATUS = 422;

export class ImportApi extends Context.Tag("@avazal/desktop/ImportApi")<
  ImportApi,
  {
    readonly connections: Effect.Effect<
      readonly SlackConnectionRef[],
      ImportApiError
    >;
    readonly importBatch: (
      workspaceId: string,
      batch: MessageImportBatch
    ) => Effect.Effect<MessageImported, ImportApiError | ImportRejected>;
    readonly importThreads: (
      workspaceId: string,
      snapshot: typeof FollowedThreadsSnapshot.Encoded
    ) => Effect.Effect<FollowedThreadsImported, ImportApiError>;
    readonly importSaved: (
      workspaceId: string,
      snapshot: SlackSavedSnapshot
    ) => Effect.Effect<SlackSavedImported, ImportApiError>;
    readonly importDrafts: (
      workspaceId: string,
      snapshot: SlackDraftsSnapshot
    ) => Effect.Effect<SlackDraftsImported, ImportApiError>;
    readonly importSidebar: (
      workspaceId: string,
      snapshot: typeof SlackSidebarSnapshot.Encoded
    ) => Effect.Effect<SidebarImported, ImportApiError>;
    readonly columnChecks: (
      workspaceId: string,
      listId: string
    ) => Effect.Effect<readonly SlackOAuthCheck[], ImportApiError>;
    readonly plan: (
      workspaceId: string
    ) => Effect.Effect<ImportPlan, ImportApiError>;
    readonly agentStatusSeen: (
      seen: typeof SlackAgentStatusSeen.Encoded
    ) => Effect.Effect<void, ImportApiError>;
    readonly typingSeen: (
      seen: typeof SlackTypingSeen.Encoded
    ) => Effect.Effect<void, ImportApiError>;
    readonly readMarked: (
      marked: typeof SlackReadMarked.Encoded
    ) => Effect.Effect<void, ImportApiError>;
  }
>() {}

export interface ImportApiOptions {
  readonly apiUrl: string;
  readonly jar: CookieJar;
  readonly request?: (url: string, init: RequestInit) => Promise<Response>;
}

const jsonBody = <A, I>(path: string, schema: Schema.Schema<A, I>, value: A) =>
  Schema.encode(Schema.parseJson(schema))(value).pipe(
    Effect.mapError(() => new ImportApiMalformed({ path }))
  );

const validJsonBody = <A, I>(
  path: string,
  schema: Schema.Schema<A, I>,
  input: I
) =>
  Schema.decode(schema)(input).pipe(
    Effect.mapError(() => new ImportApiMalformed({ path })),
    Effect.flatMap((value) => jsonBody(path, schema, value))
  );

const NO_CONTENT = 204;

const send = (method: "POST" | "PUT", body: string): RequestInit => ({
  method,
  headers: { "content-type": "application/json" },
  body,
});

const GET: RequestInit = { method: "GET" };

export const makeImportApi = ({
  apiUrl,
  jar,
  request = (url, init) => net.fetch(url, init),
}: ImportApiOptions): typeof ImportApi.Service => {
  const call = <A>(
    path: string,
    init: RequestInit,
    decode: (json: unknown) => Effect.Effect<A, unknown>
  ) =>
    Effect.tryPromise({
      try: () =>
        request(new URL(path, apiUrl).href, {
          ...init,
          headers: {
            ...init.headers,
            ...apiHeaders(jar),
          },
        }),
      catch: () => new ImportApiFailed({ path, status: 0 }),
    }).pipe(
      Effect.tap((response) => Effect.sync(() => absorbCookies(jar, response))),
      Effect.filterOrFail(
        (response) => response.ok,
        (response) => new ImportApiFailed({ path, status: response.status })
      ),
      Effect.flatMap((response) =>
        response.status === NO_CONTENT
          ? Effect.succeed<unknown>(null)
          : Effect.tryPromise({
              try: (): Promise<unknown> => response.json(),
              catch: () => new ImportApiMalformed({ path }),
            })
      ),
      Effect.flatMap((json) =>
        decode(json).pipe(
          Effect.mapError(() => new ImportApiMalformed({ path }))
        )
      )
    );

  const workspacePath = (workspaceId: string, rest: string) =>
    `/v1/chat/workspaces/${workspaceId}/${rest}`;

  return ImportApi.of({
    connections: call("/v1/chat/workspaces", GET, (json) =>
      Effect.try(() => activeSlackConnections(json))
    ).pipe(Effect.withSpan("ImportApi.connections")),
    plan: (workspaceId) =>
      call(
        workspacePath(workspaceId, "messages/import"),
        GET,
        Schema.decodeUnknown(ImportPlan)
      ).pipe(Effect.withSpan("ImportApi.plan")),
    importThreads: (workspaceId, snapshot) => {
      const path = workspacePath(workspaceId, "followed-threads");
      return validJsonBody(path, FollowedThreadsSnapshot, snapshot).pipe(
        Effect.flatMap((body) =>
          call(
            path,
            send("PUT", body),
            Schema.decodeUnknown(FollowedThreadsImported)
          )
        ),
        Effect.withSpan("ImportApi.importThreads")
      );
    },
    importSaved: (workspaceId, snapshot) => {
      const path = workspacePath(workspaceId, "slack-saved");
      return jsonBody(path, SlackSavedSnapshot, snapshot).pipe(
        Effect.flatMap((body) =>
          call(
            path,
            send("PUT", body),
            Schema.decodeUnknown(SlackSavedImported)
          )
        ),
        Effect.withSpan("ImportApi.importSaved")
      );
    },
    importDrafts: (workspaceId, snapshot) => {
      const path = workspacePath(workspaceId, "slack-drafts");
      return jsonBody(path, SlackDraftsSnapshot, snapshot).pipe(
        Effect.flatMap((body) =>
          call(
            path,
            send("PUT", body),
            Schema.decodeUnknown(SlackDraftsImported)
          )
        ),
        Effect.withSpan("ImportApi.importDrafts")
      );
    },
    importSidebar: (workspaceId, snapshot) => {
      const path = workspacePath(workspaceId, "sidebar-import");
      return validJsonBody(path, SlackSidebarSnapshot, snapshot).pipe(
        Effect.flatMap((body) =>
          call(path, send("PUT", body), Schema.decodeUnknown(SidebarImported))
        ),
        Effect.withSpan("ImportApi.importSidebar")
      );
    },
    agentStatusSeen: (seen) => {
      const path = "/v1/realtime/slack-agent-status";
      return validJsonBody(path, SlackAgentStatusSeen, seen).pipe(
        Effect.flatMap((body) =>
          call(path, send("POST", body), () => Effect.void)
        ),
        Effect.withSpan("ImportApi.agentStatusSeen")
      );
    },
    typingSeen: (seen) => {
      const path = "/v1/realtime/slack-typing";
      return validJsonBody(path, SlackTypingSeen, seen).pipe(
        Effect.flatMap((body) =>
          call(path, send("POST", body), () => Effect.void)
        ),
        Effect.withSpan("ImportApi.typingSeen")
      );
    },
    readMarked: (marked) => {
      const path = "/v1/realtime/slack-read-marked";
      return validJsonBody(path, SlackReadMarked, marked).pipe(
        Effect.flatMap((body) =>
          call(path, send("POST", body), () => Effect.void)
        ),
        Effect.withSpan("ImportApi.readMarked")
      );
    },
    columnChecks: (workspaceId, listId) => {
      const path = workspacePath(workspaceId, "dev/slack-column-checks");
      return validJsonBody(path, SlackColumnCheckRun, { listId }).pipe(
        Effect.flatMap((body) =>
          call(
            path,
            send("POST", body),
            Schema.decodeUnknown(Schema.Array(SlackOAuthCheck))
          )
        ),
        Effect.withSpan("ImportApi.columnChecks")
      );
    },
    importBatch: (workspaceId, batch) => {
      const path = workspacePath(workspaceId, "messages/import");
      return jsonBody(path, MessageImportBatch, batch).pipe(
        Effect.flatMap((body) =>
          call(path, send("PUT", body), Schema.decodeUnknown(MessageImported))
        ),
        Effect.catchIf(
          (error) =>
            error._tag === "ImportApiFailed" &&
            error.status === REJECTED_STATUS,
          () => Effect.fail(new ImportRejected())
        ),
        Effect.withSpan("ImportApi.importBatch")
      );
    },
  });
};

export const importApiLayer = (options: ImportApiOptions) =>
  Layer.succeed(ImportApi, makeImportApi(options));
