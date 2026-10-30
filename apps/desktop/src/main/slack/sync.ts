import type { FollowedThreadsImported } from "@avazal/schema/chat-followed-threads";
import type { SlackApi } from "./api";

export type SlackThreadsApi = Pick<
  SlackApi,
  "importThreads" | "slackConnections"
>;

export type SlackRead =
  | {
      readonly ok: true;
      readonly memberId: string;
      readonly teamId: string;
      readonly threads: readonly {
        readonly conversationId: string;
        readonly rootId: string;
        readonly lastReadId: string | null;
      }[];
    }
  | { readonly ok: false; readonly error: string };

type WorkspaceOutcome =
  | {
      readonly teamId: string;
      readonly status: "synced";
      readonly imported: FollowedThreadsImported;
    }
  | {
      readonly teamId: string;
      readonly status: "skipped";
      readonly reason: string;
    };

export interface SyncResult {
  readonly outcomes: readonly WorkspaceOutcome[];
  readonly throttled?: boolean;
}

export const makeSlackSync = ({
  api,
  read,
  now = Date.now,
  minIntervalMs = 0,
}: {
  readonly api: SlackThreadsApi;
  readonly read: (teamId: string) => Promise<SlackRead>;
  readonly now?: () => number;
  readonly minIntervalMs?: number;
}) => {
  let lastAt = Number.NEGATIVE_INFINITY;
  let inflight: Promise<SyncResult> | null = null;

  const once = async (): Promise<SyncResult> => {
    const connections = await api.slackConnections();
    const outcomes: WorkspaceOutcome[] = [];
    for (const connection of connections) {
      const result = await read(connection.teamId);
      if (!result.ok) {
        outcomes.push({
          teamId: connection.teamId,
          status: "skipped",
          reason: result.error,
        });
        continue;
      }
      if (result.memberId !== connection.memberId) {
        outcomes.push({
          teamId: connection.teamId,
          status: "skipped",
          reason: "account_mismatch",
        });
        continue;
      }
      const imported = await api.importThreads(connection.workspaceId, {
        memberId: result.memberId,
        threads: result.threads,
      });
      outcomes.push({ teamId: connection.teamId, status: "synced", imported });
    }
    return { outcomes };
  };

  const sync = (force = false): Promise<SyncResult> => {
    if (inflight) {
      return inflight;
    }
    if (!force && now() - lastAt < minIntervalMs) {
      return Promise.resolve({ outcomes: [], throttled: true });
    }
    lastAt = now();
    inflight = once().finally(() => {
      inflight = null;
    });
    return inflight;
  };

  return { sync };
};
