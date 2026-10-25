import { emojiGlyph } from "@/chat/emoji";
import { useChatDirectory } from "@/components/chat/chat-context";

export function EmojiGlyph({ name }: { readonly name: string }) {
  const { emoji } = useChatDirectory();
  const glyph = emojiGlyph(name, emoji);
  if (glyph.url !== null) {
    return (
      <img
        alt={`:${name}:`}
        className="inline-block size-4 align-text-bottom"
        height={16}
        src={glyph.url}
        width={16}
      />
    );
  }
  return <span>{glyph.text}</span>;
}
