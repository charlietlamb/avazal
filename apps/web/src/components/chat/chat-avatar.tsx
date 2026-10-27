import type { AvatarSize } from "@avazal/ui/lib/avatar-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { Speaker } from "@/chat/chat-directory";
import { shortcodeText } from "@/chat/emoji";
import { ContactAvatar } from "@/contacts/contact-avatar";

const SHAPE = {
  xs: "rounded-tile",
  row: "rounded-tile",
  sm: "rounded-item",
  md: "rounded-md",
  lg: "size-12 rounded-lg text-title",
  xl: "rounded-palette",
} as const;

const TILE = {
  xs: "size-4 text-3xs leading-3",
  row: "size-4.5 text-3xs leading-3",
  sm: "size-5 text-xs leading-4",
  md: "size-9 text-lg leading-6",
  lg: "text-xl leading-7",
  xl: "size-18 text-jumbo leading-9",
} as const;

const AVATAR_SIZE: Record<keyof typeof SHAPE, AvatarSize> = {
  xs: 16,
  row: 18,
  sm: 20,
  md: 36,
  lg: 40,
  xl: 72,
};

export function ChatAvatar({
  className,
  size = "sm",
  speaker,
}: {
  readonly className?: string;
  readonly size?: keyof typeof SHAPE;
  readonly speaker: Speaker;
}) {
  if (speaker.emoji !== null && speaker.imageUrl === null) {
    return (
      <span
        className={cn(
          "avatar-edge flex shrink-0 items-center justify-center bg-chip",
          SHAPE[size],
          TILE[size],
          className
        )}
      >
        {shortcodeText(speaker.emoji)}
      </span>
    );
  }
  return (
    <ContactAvatar
      className={cn("shrink-0", SHAPE[size], className)}
      email={speaker.id}
      image={speaker.imageUrl}
      name={speaker.name}
      size={AVATAR_SIZE[size]}
    />
  );
}
