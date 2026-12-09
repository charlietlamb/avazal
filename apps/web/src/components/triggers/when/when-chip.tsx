import { ComposerFrame } from "@avazal/ui/components/composer-frame/composer-frame";
import { useComposerFrameVariant } from "@avazal/ui/components/composer-frame/composer-frame-variant";
import { SURFACE_CONTROL } from "@avazal/ui/lib/theme/surface";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { SourceMark } from "@/components/triggers/when/source-mark";
import { AddGlyph } from "@/components/triggers/when/when-icons";
import { useTriggersBackend } from "@/triggers/triggers-backend";
import {
  ledgerWhenLabel,
  type WhenNames,
  whenLabel,
} from "@/triggers/when-labels";
import type { WhenValues } from "@/triggers/when-values";

const WELL_CHIP = `${SURFACE_CONTROL} pr-2 pl-1.5 text-ink hover:bg-control-hover aria-expanded:bg-control-hover`;

export function WhenChip({
  names,
  when,
  ...props
}: ComponentProps<"button"> & {
  readonly names: WhenNames;
  readonly when: WhenValues;
}) {
  const { key } = useTriggersBackend();
  const labelOf = key === "ledger" ? ledgerWhenLabel : whenLabel;
  const empty = when.sources.length === 0;
  const well = useComposerFrameVariant() === "well";
  return (
    <ComposerFrame.Chip
      aria-label="When"
      className={cn(
        empty && "text-ink-faint",
        !(empty || well) && "pl-1",
        well && !empty && WELL_CHIP
      )}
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
        {empty ? "Add a trigger" : labelOf(when, names)}
      </ComposerFrame.ChipLabel>
      {empty ? null : <ComposerFrame.Caret />}
    </ComposerFrame.Chip>
  );
}
