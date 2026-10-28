import { emojiGlyph, withSkinTone } from "@/chat/emoji";
import { useChatDirectory } from "@/components/chat/chat-context";
import { EmojiImage } from "@/components/chat/emoji-image";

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
      <EmojiImage jumbo={jumbo} key={glyph.url} name={name} url={glyph.url} />
    );
  }
  return <span title={`:${name}:`}>{glyph.text}</span>;
}
