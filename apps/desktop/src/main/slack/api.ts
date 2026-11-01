import {
  FollowedThreadsImported,
  FollowedThreadsSnapshot,
} from "@avazal/schema/chat-followed-threads";
import {
  ImportPlan,
  MessageImportBatch,
  MessageImported,
} from "@avazal/schema/chat-message-import";
import {
  SidebarImported,
  SlackSidebarSnapshot,
} from "@avazal/schema/chat-sidebar-sections";
import { DESKTOP_SCHEME } from "@avazal/schema/desktop-bridge";
import { Schema } from "effect";
import { net } from "electron";
import type { CookieJar } from "../cookie-jar";

const SlackConnection = Schema.Struct({
  workspaceId: Schema.String,
  teamId: Schema.String,
  memberId: Schema.String,
});
export type SlackConnection = typeof SlackConnection.Type;

const Connections = Schema.Array(
  Schema.Struct({
    workspace: Schema.Struct({
      id: Schema.String,
      provider: Schema.String,
      externalId: Schema.String,
    }),
    account: Schema.Struct({
      memberId: Schema.String,
      status: Schema.String,
    }),
  })
);

const decodeConnections = Schema.decodeUnknownSync(Connections);
const decodeImported = Schema.decodeUnknownSync(FollowedThreadsImported);
const decodeSnapshot = Schema.decodeUnknownSync(FollowedThreadsSnapshot);
const decodePlan = Schema.decodeUnknownSync(ImportPlan);
const decodeSidebar = Schema.decodeUnknownSync(SlackSidebarSnapshot);
const encodeSidebar = Schema.encodeSync(SlackSidebarSnapshot);
const decodeSidebarImported = Schema.decodeUnknownSync(SidebarImported);
const encodeBatch = Schema.encodeSync(MessageImportBatch);
const decodeMessageImported = Schema.decodeUnknownSync(MessageImported);

export class ApiStatusError extends Error {
  readonly status: number;

  constructor(path: string, status: number) {
    super(`${path} ${status}`);
    this.status = status;
  }
}

export interface SnapshotInput {
  readonly memberId: string;
  readonly threads: readonly {
    readonly conversationId: string;
    readonly rootId: string;
    readonly lastReadId: string | null;
  }[];
}

export interface SlackApi {
  readonly importMessages: (
    workspaceId: string,
    batch: MessageImportBatch
  ) => Promise<MessageImported>;
  readonly importPlan: (workspaceId: string) => Promise<ImportPlan>;
  readonly importSidebar: (
    workspaceId: string,
    snapshot: typeof SlackSidebarSnapshot.Encoded
  ) => Promise<SidebarImported>;
  readonly importThreads: (
    workspaceId: string,
    snapshot: SnapshotInput
  ) => Promise<FollowedThreadsImported>;
  readonly slackConnections: () => Promise<readonly SlackConnection[]>;
}

export const makeSlackApi = ({
  apiUrl,
  jar,
  request = (url, init) => net.fetch(url, init),
}: {
  readonly apiUrl: string;
  readonly jar: CookieJar;
  readonly request?: (url: string, init: RequestInit) => Promise<Response>;
}): SlackApi => {
  const call = async (path: string, init: RequestInit) => {
    const response = await request(new URL(path, apiUrl).href, {
      ...init,
      headers: {
        ...init.headers,
        cookie: jar.header(),
        "electron-origin": `${DESKTOP_SCHEME}:/`,
      },
    });
    jar.merge(response.headers.getSetCookie());
    if (!response.ok) {
      throw new ApiStatusError(path, response.status);
    }
    return response.json() as Promise<unknown>;
  };

  return {
    slackConnections: async () =>
      decodeConnections(await call("/v1/chat/workspaces", { method: "GET" }))
        .filter(
          (connection) =>
            connection.workspace.provider === "slack" &&
            connection.account.status === "active"
        )
        .map((connection) => ({
          workspaceId: connection.workspace.id,
          teamId: connection.workspace.externalId,
          memberId: connection.account.memberId,
        })),
    importThreads: async (workspaceId, snapshot) =>
      decodeImported(
        await call(`/v1/chat/workspaces/${workspaceId}/followed-threads`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(decodeSnapshot(snapshot)),
        })
      ),
    importSidebar: async (workspaceId, snapshot) =>
      decodeSidebarImported(
        await call(`/v1/chat/workspaces/${workspaceId}/sidebar-import`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(encodeSidebar(decodeSidebar(snapshot))),
        })
      ),
    importPlan: async (workspaceId) =>
      decodePlan(
        await call(`/v1/chat/workspaces/${workspaceId}/messages/import`, {
          method: "GET",
        })
      ),
    importMessages: async (workspaceId, batch) =>
      decodeMessageImported(
        await call(`/v1/chat/workspaces/${workspaceId}/messages/import`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(encodeBatch(batch)),
        })
      ),
  };
};
