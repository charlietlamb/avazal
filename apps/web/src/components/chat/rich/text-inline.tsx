import type { TextStyle } from "@avazal/schema/chat-rich-text";
import { cn } from "@avazal/ui/lib/utils";
import type { InlineProps } from "@/components/chat/rich/inline-props";

const styleClass = (style: TextStyle | undefined) =>
  cn(
    style?.bold && "font-bold text-ink",
    style?.italic && "italic",
    style?.underline && "underline underline-offset-3",
    style?.strike && "text-ink-faint line-through",
    style?.code &&
      "inline-block rounded-item bg-chip px-1.25 py-px font-mono text-ink-menu text-xs leading-4.5"
  );

export function TextInline({ inline }: InlineProps<"Text">) {
  return <span className={styleClass(inline.style)}>{inline.text}</span>;
}
