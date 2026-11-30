import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import type { Member } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { Effect } from "effect";

export const providerMessageMembers = (
  chat: Pick<ChatSession, "memberInfo">,
  workspaceId: ChatWorkspaceId,
  authorIds: readonly (ExternalId | null)[]
) =>
  Effect.forEach(
    [...new Set(authorIds.filter((id) => id !== null))],
    (authorId) =>
      chat.memberInfo(authorId).pipe(
        Effect.map((page): readonly Member[] =>
          page.changes.flatMap((change) =>
            change._tag === "MemberUpserted" &&
            change.member.externalId === authorId
              ? [{ ...change.member, workspaceId }]
              : []
          )
        ),
        Effect.catchTags({
          RateLimited: () => Effect.succeed([]),
          Transient: () => Effect.succeed([]),
          ProviderUnavailable: () => Effect.succeed([]),
        })
      ),
    { concurrency: 8 }
  ).pipe(
    Effect.map((members) => members.flat()),
    Effect.withSpan("ChatSearch.messageMembers")
  );
