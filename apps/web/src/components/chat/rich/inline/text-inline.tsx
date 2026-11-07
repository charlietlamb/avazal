import type { TextStyle } from "@avazal/schema/chat/messages/rich-text";
import { cn } from "@avazal/ui/lib/utils";
import type { InlineProps } from "@/components/chat/rich/inline/inline-props";

const styleClass = (style: TextStyle | undefined) =>
  cn(
    style?.bold && "font-bold text-ink",
    style?.italic && "italic",
    style?.underline && "underline underline-offset-3",
    style?.strike && "text-ink-faint line-through",
    style?.code && "code-inline"
  );

export function TextInline({ inline }: InlineProps<"Text">) {
  return <span className={styleClass(inline.style)}>{inline.text}</span>;
}
