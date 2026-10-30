import { ChatFollowedThreads } from "@avazal/chat-sync/chat-followed-threads";
import type { FollowedThreadsSnapshot } from "@avazal/schema/chat-followed-threads";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { CurrentMember } from "@avazal/schema/principal";
import { Effect } from "effect";
import { answeredIn } from "./answered";

const answered = answeredIn("ChatWriteApi");

export const chatImportFollowedThreads = ({
  path,
  payload,
}: {
  readonly path: { readonly workspaceId: ChatWorkspaceId };
  readonly payload: FollowedThreadsSnapshot;
}) =>
  answered(
    "importFollowedThreads",
    Effect.flatMap(
      Effect.zip(ChatFollowedThreads, CurrentMember),
      ([threads, session]) =>
        threads.importSnapshot(session, path.workspaceId, payload)
    )
  ).pipe(Effect.annotateLogs({ workspaceId: path.workspaceId }));
