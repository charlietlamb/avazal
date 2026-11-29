import { AvatarStack } from "@avazal/ui/components/avatar/avatar-stack";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import type { PresenceViewer } from "@/components/shared/shared-api";

const SHOWN = 4;

export function SharedPresence({
  viewers,
}: {
  readonly viewers: readonly PresenceViewer[];
}) {
  if (viewers.length === 0) {
    return null;
  }
  const extra = viewers.length - SHOWN;
  return (
    <div
      aria-label={`Viewing now: ${viewers.map(({ name }) => name).join(", ")}`}
      className="flex shrink-0 items-center gap-1.5"
      role="img"
    >
      <AvatarStack size={20}>
        {viewers.slice(0, SHOWN).map(({ image, name }) => (
          <ChatAvatar
            key={`${name}:${image ?? ""}`}
            size="sm"
            speaker={{
              emoji: null,
              id: name,
              imageUrl: image,
              isApp: false,
              name,
            }}
          />
        ))}
      </AvatarStack>
      {extra > 0 ? (
        <span className="font-medium text-ink-muted text-xs">+{extra}</span>
      ) : null}
    </div>
  );
}
