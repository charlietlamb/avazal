import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { styleClass } from "@avazal/ui/lib/text/text-style";
import { cn } from "@avazal/ui/lib/utils";
import type { InlineProps } from "@/components/chat/rich/inline/inline-props";

export function TextLink({ inline }: InlineProps<"Link">) {
  return (
    <a
      className={cn(
        styleClass(inline.style),
        `rounded-xs underline-offset-3 outline-none hover:underline ${FOCUS_RING}`
      )}
      href={inline.url}
      rel="noreferrer"
      target="_blank"
      title={inline.url}
    >
      {inline.text}
    </a>
  );
}
