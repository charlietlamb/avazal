import type { ExternalId } from "@avazal/schema/chat-ids";
import type { Reaction } from "@avazal/schema/chat-message";

export type ReactorPart =
  | { readonly kind: "member"; readonly memberId: ExternalId }
  | { readonly kind: "text"; readonly text: string };

const text = (value: string): ReactorPart => ({ kind: "text", text: value });

export const reactorParts = (
  reaction: Reaction,
  me: ExternalId | null
): readonly ReactorPart[] => {
  const mine = me !== null && reaction.memberIds.includes(me);
  const hidden = reaction.count - reaction.memberIds.length;
  const names: readonly ReactorPart[] = [
    ...reaction.memberIds
      .filter((id) => id !== me)
      .map((memberId): ReactorPart => ({ kind: "member", memberId })),
    ...(hidden > 0
      ? [text(hidden === 1 ? "1 other" : `${hidden} others`)]
      : []),
    ...(mine ? [text("you")] : []),
  ];
  const subject =
    names.length === 1 && mine
      ? [text("You")]
      : names.flatMap((part, index) => {
          if (index === 0) {
            return [part];
          }
          return [text(index === names.length - 1 ? " and " : ", "), part];
        });
  return [...subject, text(` reacted with :${reaction.emoji}:`)];
};
