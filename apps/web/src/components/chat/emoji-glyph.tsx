import { emojiGlyph, withSkinTone } from "@/chat/emoji";
import { useChatDirectory } from "@/components/chat/chat-context";
import { EmojiImage } from "@/components/chat/emoji-image";

export function EmojiGlyph({
  jumbo = false,
  name,
  skinTone,
  url,
}: {
  readonly jumbo?: boolean;
  readonly name: string;
  readonly skinTone?: number;
  readonly url?: string;
}) {
  const { emoji } = useChatDirectory();
  const glyph = withSkinTone(emojiGlyph(name, emoji, url), skinTone);
  if (glyph.url !== null) {
    return (
      <EmojiImage jumbo={jumbo} key={glyph.url} name={name} url={glyph.url} />
    );
  }
  return <span title={`:${name}:`}>{glyph.text}</span>;
}
