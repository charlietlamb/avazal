import { TooltipContent } from "@avazal/ui/components/overlays/tooltip";
import type { ReactNode } from "react";
import { EmojiGlyph } from "@/components/chat/emoji/emoji-glyph";

export function EmojiTooltipContent({
  children,
  name,
  skinTone,
  url,
}: {
  readonly children?: ReactNode;
  readonly name: string;
  readonly skinTone?: number;
  readonly url?: string;
}) {
  return (
    <TooltipContent className="max-w-60 flex-col gap-2 p-3 text-center text-[13px] leading-4.5">
      <span className="flex size-16 items-center justify-center text-[56px] leading-none [&_img]:size-16">
        <EmojiGlyph jumbo name={name} skinTone={skinTone} url={url} />
      </span>
      <span className="font-bold">:{name}:</span>
      {children}
    </TooltipContent>
  );
}
