import { TooltipTrigger } from "@avazal/ui/components/overlays/tooltip";
import { use } from "react";
import { ChatEmojiTarget } from "@/components/chat/emoji/chat-emoji-target";
import { EmojiGlyph } from "@/components/chat/emoji/emoji-glyph";
import type { InlineProps } from "@/components/chat/rich/inline/inline-props";
import { RichTextContext } from "@/components/chat/rich/rich-text-context";

const EMOJI_TOOLTIP_DELAY_MS = 300;

export function EmojiInline({ inline }: InlineProps<"Emoji">) {
  const { state } = use(RichTextContext);
  return (
    <ChatEmojiTarget
      name={inline.name}
      skinTone={inline.skinTone}
      url={inline.url}
    >
      <TooltipTrigger
        delay={EMOJI_TOOLTIP_DELAY_MS}
        render={<span data-emoji={inline.name} />}
      >
        <EmojiGlyph
          jumbo={state.jumbo}
          name={inline.name}
          skinTone={inline.skinTone}
          url={inline.url}
        />
      </TooltipTrigger>
    </ChatEmojiTarget>
  );
}
