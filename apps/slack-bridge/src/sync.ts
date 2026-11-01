import {
  activeSlackConnections,
  type SlackConnectionRef,
} from "@avazal/schema/chat-connection-ref";
import {
  FollowedThreadsImported,
  FollowedThreadsSnapshot,
} from "@avazal/schema/chat-followed-threads";
import {
  type SnapshotSkipped,
  type SnapshotSynced,
  snapshotSkipped,
} from "@avazal/schema/chat-snapshot-outcome";
import { Effect, Schema } from "effect";
import {
  type AvazalClient,
  AvazalFailed,
  avazalRequest,
} from "./avazal-request";
import type { PageRead } from "./page-read";
import { TeamSkipped, teamSnapshot } from "./team-snapshot";

export type TeamOutcome =
  | (SnapshotSynced & { readonly result: FollowedThreadsImported })
  | SnapshotSkipped;

export interface SyncDeps extends AvazalClient {
  readonly readPage: (teamId: string) => Promise<PageRead>;
}

const encodeSnapshot = Schema.encodeSync(FollowedThreadsSnapshot);
const decodeImported = Schema.decodeUnknown(FollowedThreadsImported);

const syncTeam = (deps: SyncDeps, connection: SlackConnectionRef) =>
  Effect.tryPromise({
    try: () => deps.readPage(connection.teamId),
    catch: () => new TeamSkipped({ reason: "slack_tab_unavailable" }),
  }).pipe(
    Effect.flatMap((read) => teamSnapshot(read, connection)),
    Effect.flatMap((snapshot) =>
      avazalRequest(
        deps,
        `/v1/chat/workspaces/${connection.workspaceId}/followed-threads`,
        {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(encodeSnapshot(snapshot)),
        }
      ).pipe(
        Effect.mapError((error) => new TeamSkipped({ reason: error.reason }))
      )
    ),
    Effect.flatMap((json) =>
      decodeImported(json).pipe(
        Effect.mapError(
          () => new TeamSkipped({ reason: "avazal_invalid_response" })
        )
      )
    ),
    Effect.map(
      (result): TeamOutcome => ({
        teamId: connection.teamId,
        status: "synced",
        result,
      })
    ),
    Effect.catchTag("TeamSkipped", (skipped) =>
      Effect.succeed(snapshotSkipped(connection.teamId, skipped.reason))
    )
  );

export const syncFollowedThreads = (deps: SyncDeps) =>
  avazalRequest(deps, "/v1/chat/workspaces").pipe(
    Effect.flatMap((json) =>
      Effect.try({
        try: () => activeSlackConnections(json),
        catch: () => new AvazalFailed({ reason: "avazal_invalid_workspaces" }),
      })
    ),
    Effect.flatMap((connections) =>
      Effect.forEach(connections, (connection) => syncTeam(deps, connection))
    ),
    Effect.withSpan("SlackBridge.syncFollowedThreads")
  );
