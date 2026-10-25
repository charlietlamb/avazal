import { ChatReads } from "@avazal/chat/chat-reads";
import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat-ids";
import { CurrentSession } from "@avazal/schema/mail";
import { Effect } from "effect";
import { found } from "./found";

interface MemberRequest {
  readonly path: {
    readonly memberId: ExternalId;
    readonly workspaceId: ChatWorkspaceId;
  };
}

export const chatMember = ({ path }: MemberRequest) =>
  Effect.gen(function* () {
    const reads = yield* ChatReads;
    return yield* found(
      reads.member(yield* CurrentSession, path.workspaceId, path.memberId)
    );
  }).pipe(
    Effect.withSpan("ChatPeopleApi.member"),
    Effect.annotateLogs({
      workspaceId: path.workspaceId,
      memberId: path.memberId,
    })
  );

interface MembersRequest {
  readonly path: { readonly workspaceId: ChatWorkspaceId };
  readonly urlParams: { readonly query?: string | undefined };
}

export const chatMembers = ({ path, urlParams }: MembersRequest) =>
  Effect.gen(function* () {
    const reads = yield* ChatReads;
    return yield* found(
      reads.members(
        yield* CurrentSession,
        path.workspaceId,
        urlParams.query ?? ""
      )
    );
  }).pipe(
    Effect.withSpan("ChatPeopleApi.members"),
    Effect.annotateLogs({ workspaceId: path.workspaceId })
  );
