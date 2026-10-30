import {
  FOLLOWED_THREADS_MAX,
  FollowedThreadsImported,
  FollowedThreadsSnapshot,
} from "@avazal/schema/chat-followed-threads";
import { Schema } from "effect";
import type { PageResult } from "./slack-page";

export const PAGE_SIZE = 100;
export const MAX_PAGES = FOLLOWED_THREADS_MAX / PAGE_SIZE;

const Connections = Schema.Array(
  Schema.Struct({
    workspace: Schema.Struct({
      id: Schema.String,
      provider: Schema.String,
      externalId: Schema.String,
    }),
    account: Schema.Struct({ memberId: Schema.String, status: Schema.String }),
  })
);

export type TeamOutcome =
  | {
      readonly teamId: string;
      readonly status: "synced";
      readonly result: FollowedThreadsImported;
    }
  | {
      readonly teamId: string;
      readonly status: "skipped";
      readonly reason: string;
    };

export interface SyncDeps {
  readonly fetch: (url: string, init?: RequestInit) => Promise<Response>;
  readonly origin: string;
  readonly readPage: (teamId: string) => Promise<PageResult>;
}

const UNREAD = /^0+\.0+$/;

export const toSnapshot = (
  page: Extract<PageResult, { ok: true }>
): FollowedThreadsSnapshot =>
  Schema.decodeUnknownSync(FollowedThreadsSnapshot)({
    memberId: page.userId,
    threads: [
      ...new Map(
        page.threads.map((thread) => [
          `${thread.channel_id}:${thread.timestamp}`,
          {
            conversationId: thread.channel_id,
            rootId: thread.timestamp,
            lastReadId:
              thread.last_read && !UNREAD.test(thread.last_read)
                ? thread.last_read
                : null,
          },
        ])
      ).values(),
    ],
  });

const request = async (deps: SyncDeps, path: string, init?: RequestInit) => {
  const response = await deps.fetch(`${deps.origin}${path}`, {
    credentials: "include",
    cache: "no-store",
    ...init,
  });
  if (response.status === 401) {
    throw new Error("avazal_signed_out");
  }
  if (!response.ok) {
    throw new Error(`avazal_${response.status}`);
  }
  return response.json();
};

export const syncFollowedThreads = async (
  deps: SyncDeps
): Promise<readonly TeamOutcome[]> => {
  const connections = Schema.decodeUnknownSync(Connections)(
    await request(deps, "/v1/chat/workspaces")
  ).filter(
    (connection) =>
      connection.workspace.provider === "slack" &&
      connection.account.status === "active"
  );
  const outcomes: TeamOutcome[] = [];
  for (const { workspace, account } of connections) {
    const teamId = workspace.externalId;
    const page = await deps.readPage(teamId);
    if (!page.ok) {
      outcomes.push({ teamId, status: "skipped", reason: page.error });
      continue;
    }
    if (page.teamId !== teamId || page.userId !== account.memberId) {
      outcomes.push({ teamId, status: "skipped", reason: "different_account" });
      continue;
    }
    const result = Schema.decodeUnknownSync(FollowedThreadsImported)(
      await request(
        deps,
        `/v1/chat/workspaces/${workspace.id}/followed-threads`,
        {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(toSnapshot(page)),
        }
      )
    );
    outcomes.push({ teamId, status: "synced", result });
  }
  return outcomes;
};
