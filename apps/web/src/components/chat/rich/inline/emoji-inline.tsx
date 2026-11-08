import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { use } from "react";
import { EmojiGlyph } from "@/components/chat/emoji/emoji-glyph";
import type { InlineProps } from "@/components/chat/rich/inline/inline-props";
import { RichTextContext } from "@/components/chat/rich/rich-text-context";

const EMOJI_TOOLTIP_DELAY_MS = 300;

export function EmojiInline({ inline }: InlineProps<"Emoji">) {
  const { state } = use(RichTextContext);
  const glyph = (jumbo: boolean) => (
    <EmojiGlyph
      jumbo={jumbo}
      name={inline.name}
      skinTone={inline.skinTone}
      url={inline.url}
    />
  );
  return (
    <Tooltip>
      <TooltipTrigger
        delay={EMOJI_TOOLTIP_DELAY_MS}
        render={<span data-emoji={inline.name} />}
      >
        {glyph(state.jumbo)}
      </TooltipTrigger>
      <TooltipContent className="flex-col gap-2 p-3 font-bold text-[13px] leading-4.5">
        <span className="flex size-16 items-center justify-center text-[56px] leading-none [&_img]:size-16">
          {glyph(true)}
        </span>
        <span>:{inline.name}:</span>
      </TooltipContent>
    </Tooltip>
  );
}
