import type { ExternalId } from "@avazal/schema/chat/ids";
import type { Reaction } from "@avazal/schema/chat/messages/message";
import { plural } from "@avazal/ui/lib/text/plural";

export type ReactorPart =
  | { readonly kind: "member"; readonly memberId: ExternalId }
  | { readonly kind: "text"; readonly text: string };

const text = (value: string): ReactorPart => ({ kind: "text", text: value });

export const reactedBy = (reaction: Reaction, me: ExternalId | null) =>
  me !== null && reaction.memberIds.includes(me);

export const reactedWith = (
  reactions: readonly Reaction[],
  emoji: string,
  me: ExternalId | null
) =>
  reactions.some(
    (reaction) => reaction.emoji === emoji && reactedBy(reaction, me)
  );

export const reactorParts = (
  reaction: Reaction,
  me: ExternalId | null
): readonly ReactorPart[] => {
  const mine = reactedBy(reaction, me);
  const hidden = reaction.count - reaction.memberIds.length;
  const names: readonly ReactorPart[] = [
    ...(mine ? [text("You")] : []),
    ...reaction.memberIds
      .filter((id) => id !== me)
      .map((memberId): ReactorPart => ({ kind: "member", memberId })),
    ...(hidden > 0 ? [text(plural(hidden, "other"))] : []),
  ];
  return names.flatMap((part, index) =>
    index === 0
      ? [part]
      : [text(index === names.length - 1 ? " and " : ", "), part]
  );
};
