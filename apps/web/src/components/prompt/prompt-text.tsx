import { InlineRef } from "@avazal/ui/components/inline-ref/inline-ref";
import { cn } from "@avazal/ui/lib/utils";
import { Fragment } from "react";
import { type PromptValue, refFace } from "@/prompt/prompt-dom";

export function PromptText({
  className,
  value: { refs, text },
}: {
  readonly className?: string;
  readonly value: PromptValue;
}) {
  return (
    <span className={cn("min-w-0", className)} data-design="prompt-text">
      {refs.map((ref, index) => {
        const { icon, label, tone } = refFace(ref);
        return (
          <Fragment key={`${ref.start}:${ref.id}`}>
            {text.slice(refs[index - 1]?.end ?? 0, ref.start)}
            <InlineRef tone={tone}>
              {icon === null ? null : <InlineRef.Icon>{icon}</InlineRef.Icon>}
              <InlineRef.Label>{label}</InlineRef.Label>
            </InlineRef>
          </Fragment>
        );
      })}
      {text.slice(refs.at(-1)?.end ?? 0)}
    </span>
  );
}
