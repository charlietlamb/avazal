import {
  Tooltip,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { use } from "react";
import { EmojiGlyph } from "@/components/chat/emoji/emoji-glyph";
import { EmojiTooltipContent } from "@/components/chat/emoji/emoji-tooltip-content";
import type { InlineProps } from "@/components/chat/rich/inline/inline-props";
import { RichTextContext } from "@/components/chat/rich/rich-text-context";

const EMOJI_TOOLTIP_DELAY_MS = 300;

export function EmojiInline({ inline }: InlineProps<"Emoji">) {
  const { state } = use(RichTextContext);
  return (
    <Tooltip>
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
      <EmojiTooltipContent
        name={inline.name}
        skinTone={inline.skinTone}
        url={inline.url}
      />
    </Tooltip>
  );
}
