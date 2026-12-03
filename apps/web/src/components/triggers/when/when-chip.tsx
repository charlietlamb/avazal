import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { ComposeChip } from "@/components/triggers/compose/compose-chip";
import { SourceMark } from "@/components/triggers/when/source-mark";
import { AddGlyph } from "@/components/triggers/when/when-icons";
import { type WhenNames, whenLabel } from "@/triggers/when-labels";
import type { WhenValues } from "@/triggers/when-values";

export function WhenChip({
  names,
  when,
  ...props
}: ComponentProps<"button"> & {
  readonly names: WhenNames;
  readonly when: WhenValues;
}) {
  const empty = when.sources.length === 0;
  return (
    <ComposeChip
      aria-label="When"
      caret={!empty}
      className={cn(empty ? "text-ink-faint" : "pl-1")}
      data-design="when-chip"
      icon={
        empty ? (
          <AddGlyph className="text-icon" />
        ) : (
          <span className="flex items-center gap-0.75">
            {when.sources.map(({ _tag }) => (
              <SourceMark key={_tag} size={13} tag={_tag} />
            ))}
          </span>
        )
      }
      {...props}
    >
      {empty ? "Add a trigger" : whenLabel(when, names)}
    </ComposeChip>
  );
}
