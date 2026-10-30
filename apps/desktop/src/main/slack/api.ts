import {
  FollowedThreadsImported,
  FollowedThreadsSnapshot,
} from "@avazal/schema/chat-followed-threads";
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

export interface SnapshotInput {
  readonly memberId: string;
  readonly threads: readonly {
    readonly conversationId: string;
    readonly rootId: string;
    readonly lastReadId: string | null;
  }[];
}

export interface SlackApi {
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
      throw new Error(`${path} ${response.status}`);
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
  };
};
