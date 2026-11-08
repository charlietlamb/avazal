import type { BlockProps } from "@/components/chat/blocks/block-props";
import { RichTextView } from "@/components/chat/rich-text";

export function ContextBlock({ block }: BlockProps<"context">) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {block.elements.map((element, index) =>
        element.kind === "image" ? (
          <img
            alt={element.alt}
            className="size-4 shrink-0 rounded-tile object-cover"
            height={16}
            key={`image:${index}`}
            src={element.url}
            width={16}
          />
        ) : (
          <RichTextView
            className="text-ink-faint text-xs"
            content={element.text}
            key={`text:${index}`}
          />
        )
      )}
    </div>
  );
}
