import type { AvatarSize } from "@avazal/ui/lib/styles/avatar-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { Speaker } from "@/chat/directory/chat-directory";
import { emojiGlyph } from "@/chat/emoji/emoji";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { ContactAvatar } from "@/contacts/contact-avatar";

const SHORTCODE_EDGES = /^:|:$/g;

const SHAPE = {
  xs: "rounded-tile",
  row: "rounded-tile",
  sm: "rounded-item",
  comment: "rounded-sm",
  message: "rounded-md",
  md: "rounded-md",
  lg: "size-12 rounded-lg text-title",
  xl: "rounded-palette",
} as const;

const TILE = {
  xs: "size-4 text-3xs leading-3",
  row: "size-4.5 text-3xs leading-3",
  sm: "size-5 text-xs leading-4",
  comment: "size-6 text-xs leading-3",
  message: "size-8 text-base leading-5",
  md: "size-9 text-lg leading-6",
  lg: "text-xl leading-7",
  xl: "size-18 text-jumbo leading-9",
} as const;

const AVATAR_SIZE: Record<keyof typeof SHAPE, AvatarSize> = {
  xs: 16,
  row: 18,
  sm: 20,
  comment: 24,
  message: 32,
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
  const { emoji } = useChatDirectory();
  const glyph = emojiGlyph(
    (speaker.emoji ?? "").replace(SHORTCODE_EDGES, ""),
    emoji
  );
  const image = speaker.imageUrl ?? glyph.url;
  if (image === null && glyph.text !== null && !glyph.text.startsWith(":")) {
    return (
      <span
        className={cn(
          "avatar-edge flex shrink-0 items-center justify-center overflow-hidden bg-chip",
          SHAPE[size],
          TILE[size],
          className
        )}
      >
        {glyph.text}
      </span>
    );
  }
  return (
    <ContactAvatar
      className={cn("shrink-0", SHAPE[size], className)}
      email={speaker.id}
      image={image}
      name={speaker.name}
      size={AVATAR_SIZE[size]}
    />
  );
}
