import { ComposerFrame } from "@avazal/ui/components/composer-frame/composer-frame";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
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
    <ComposerFrame.Chip
      aria-label="When"
      className={cn(empty ? "text-ink-faint" : "pl-1")}
      data-design="when-chip"
      {...props}
    >
      {empty ? (
        <AddGlyph className="text-icon" />
      ) : (
        <span className="flex items-center gap-0.75">
          {when.sources.map(({ _tag }) => (
            <SourceMark key={_tag} size={13} tag={_tag} />
          ))}
        </span>
      )}
      <ComposerFrame.ChipLabel>
        {empty ? "Add a trigger" : whenLabel(when, names)}
      </ComposerFrame.ChipLabel>
      {empty ? null : <ComposerFrame.Caret />}
    </ComposerFrame.Chip>
  );
}
