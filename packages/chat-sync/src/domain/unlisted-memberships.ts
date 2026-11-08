import type { ChatChange, ChatChangeOf } from "@avazal/chat/domain/changes";
import type { ExternalId } from "@avazal/schema/chat/ids";

export const listedFor = (
  changes: readonly ChatChange[],
  memberId: ExternalId
): readonly string[] =>
  changes.flatMap((change) =>
    change._tag === "MembershipSet" &&
    change.memberId === memberId &&
    change.state === "joined"
      ? [change.conversationId]
      : []
  );

export const unlistedMemberships = (input: {
  readonly at: Date;
  readonly joined: readonly { readonly externalId: ExternalId }[];
  readonly listed: ReadonlySet<string>;
  readonly memberId: ExternalId;
}): readonly ChatChangeOf<"MembershipSet">[] =>
  input.listed.size === 0
    ? []
    : input.joined
        .filter((conversation) => !input.listed.has(conversation.externalId))
        .map((conversation) => ({
          _tag: "MembershipSet",
          conversationId: conversation.externalId,
          memberId: input.memberId,
          state: "left",
          at: input.at,
        }));
