import { cn } from "@avazal/ui/lib/utils";
import { emojiGlyph, withSkinTone } from "@/chat/emoji";
import { useChatDirectory } from "@/components/chat/chat-context";

export function EmojiGlyph({
  jumbo = false,
  name,
  skinTone,
}: {
  readonly jumbo?: boolean;
  readonly name: string;
  readonly skinTone?: number;
}) {
  const { emoji } = useChatDirectory();
  const glyph = withSkinTone(emojiGlyph(name, emoji), skinTone);
  if (glyph.url !== null) {
    return (
      <img
        alt={`:${name}:`}
        className={cn(
          "inline-block align-text-bottom",
          jumbo ? "size-8" : "size-4"
        )}
        height={jumbo ? 32 : 16}
        src={glyph.url}
        title={`:${name}:`}
        width={jumbo ? 32 : 16}
      />
    );
  }
  return <span title={`:${name}:`}>{glyph.text}</span>;
}
