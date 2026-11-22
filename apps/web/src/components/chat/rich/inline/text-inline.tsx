import type { TextStyle } from "@avazal/schema/chat/messages/rich-text";
import { cn } from "@avazal/ui/lib/utils";
import { Fragment } from "react";
import type { InlineProps } from "@/components/chat/rich/inline/inline-props";

const PARAGRAPH_BREAK = "\n\n";

export const styleClass = (style: TextStyle | undefined) =>
  cn(
    style?.bold && "font-bold text-ink",
    style?.italic && "italic",
    style?.underline && "underline underline-offset-3",
    style?.strike && "text-ink-faint line-through",
    style?.code && "code-inline"
  );

export function TextInline({ inline }: InlineProps<"Text">) {
  const [first, ...rest] = inline.text.split(PARAGRAPH_BREAK);
  return (
    <span className={styleClass(inline.style)}>
      {first}
      {rest.map((paragraph, at) => (
        <Fragment key={`paragraph:${at}`}>
          <span className="block h-1.25" data-paragraph-break="" />
          {paragraph}
        </Fragment>
      ))}
    </span>
  );
}
