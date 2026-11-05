import { use } from "react";
import { EmojiGlyph } from "@/components/chat/emoji-glyph";
import type { InlineProps } from "@/components/chat/rich/inline-props";
import { RichTextContext } from "@/components/chat/rich/rich-text-context";

export function EmojiInline({ inline }: InlineProps<"Emoji">) {
  const { state } = use(RichTextContext);
  return (
    <EmojiGlyph
      jumbo={state.jumbo}
      name={inline.name}
      skinTone={inline.skinTone}
      url={inline.url}
    />
  );
}
