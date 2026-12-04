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

const jsonBody = <A, I>(schema: Schema.Schema<A, I>, value: A) =>
  Schema.encode(Schema.parseJson(schema))(value);

const validJsonBody = <A, I>(schema: Schema.Schema<A, I>, input: I) =>
  Schema.decode(schema)(input).pipe(
    Effect.flatMap((value) => jsonBody(schema, value))
  );

const NO_CONTENT = 204;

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

  const write = <A>(
    path: string,
    body: Effect.Effect<string, unknown>,
    decode: (json: unknown) => Effect.Effect<A, unknown>,
    method: "POST" | "PUT" = "PUT"
  ) =>
    body.pipe(
      Effect.mapError(() => new ImportApiMalformed({ path })),
      Effect.flatMap((json) =>
        call(
          path,
          {
            method,
            headers: { "content-type": "application/json" },
            body: json,
          },
          decode
        )
      )
    );

  const event =
    <A, I>(name: string, route: string, schema: Schema.Schema<A, I>) =>
    (input: I) =>
      write(
        `/v1/realtime/${route}`,
        validJsonBody(schema, input),
        () => Effect.void,
        "POST"
      ).pipe(Effect.withSpan(`ImportApi.${name}`));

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
    importThreads: (workspaceId, snapshot) =>
      write(
        workspacePath(workspaceId, "followed-threads"),
        validJsonBody(FollowedThreadsSnapshot, snapshot),
        Schema.decodeUnknown(FollowedThreadsImported)
      ).pipe(Effect.withSpan("ImportApi.importThreads")),
    importSaved: (workspaceId, snapshot) =>
      write(
        workspacePath(workspaceId, "slack-saved"),
        jsonBody(SlackSavedSnapshot, snapshot),
        Schema.decodeUnknown(SlackSavedImported)
      ).pipe(Effect.withSpan("ImportApi.importSaved")),
    importDrafts: (workspaceId, snapshot) =>
      write(
        workspacePath(workspaceId, "slack-drafts"),
        jsonBody(SlackDraftsSnapshot, snapshot),
        Schema.decodeUnknown(SlackDraftsImported)
      ).pipe(Effect.withSpan("ImportApi.importDrafts")),
    importSidebar: (workspaceId, snapshot) =>
      write(
        workspacePath(workspaceId, "sidebar-import"),
        validJsonBody(SlackSidebarSnapshot, snapshot),
        Schema.decodeUnknown(SidebarImported)
      ).pipe(Effect.withSpan("ImportApi.importSidebar")),
    agentStatusSeen: event(
      "agentStatusSeen",
      "slack-agent-status",
      SlackAgentStatusSeen
    ),
    typingSeen: event("typingSeen", "slack-typing", SlackTypingSeen),
    readMarked: event("readMarked", "slack-read-marked", SlackReadMarked),
    columnChecks: (workspaceId, listId) =>
      write(
        workspacePath(workspaceId, "dev/slack-column-checks"),
        validJsonBody(SlackColumnCheckRun, { listId }),
        Schema.decodeUnknown(Schema.Array(SlackOAuthCheck)),
        "POST"
      ).pipe(Effect.withSpan("ImportApi.columnChecks")),
    importBatch: (workspaceId, batch) =>
      write(
        workspacePath(workspaceId, "messages/import"),
        jsonBody(MessageImportBatch, batch),
        Schema.decodeUnknown(MessageImported)
      ).pipe(
        Effect.catchIf(
          (error) =>
            error._tag === "ImportApiFailed" &&
            error.status === REJECTED_STATUS,
          () => Effect.fail(new ImportRejected())
        ),
        Effect.withSpan("ImportApi.importBatch")
      ),
  });
};

export const importApiLayer = (options: ImportApiOptions) =>
  Layer.succeed(ImportApi, makeImportApi(options));
