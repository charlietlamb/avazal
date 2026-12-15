import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { EmojiGlyph } from "@/components/chat/emoji/emoji-glyph";

export function EmojiChoice({
  className,
  name,
  tone,
  ...props
}: Omit<ComponentProps<"button">, "children"> & {
  readonly name: string;
  readonly tone: number | undefined;
}) {
  return (
    <button
      aria-label={`:${name}:`}
      className={cn(
        "flex h-8 items-center justify-center rounded-sm text-subject leading-none outline-none [&_img]:size-5.5",
        className
      )}
      type="button"
      {...props}
    >
      <EmojiGlyph name={name} skinTone={tone} />
    </button>
  );
}
