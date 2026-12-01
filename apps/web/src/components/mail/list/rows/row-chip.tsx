import { plural } from "@avazal/ui/lib/text/plural";
import { cn } from "@avazal/ui/lib/utils";
import { ArrowCounterClockwiseIcon, SparkleIcon } from "@phosphor-icons/react";
import { RowChipLane } from "@/components/mail/list/rows/row-chip-lane";
import type { RowChip as Chip } from "@/mail/list/row-chip";

const CHIP =
  "flex h-5 items-center gap-1.25 rounded-item px-1.5 font-medium text-xs leading-4";

const CHIPS = {
  ready: {
    Glyph: SparkleIcon,
    label: "Draft ready",
    look: "bg-alpha-4 text-ink-muted",
    weight: "fill",
  },
  redraft: {
    Glyph: ArrowCounterClockwiseIcon,
    label: "Redraft",
    look: "text-ink-faint ring-[0.5px] ring-tab-edge ring-inset",
    weight: "bold",
  },
} as const;

export function RowChip({ chip }: { readonly chip: Chip | null }) {
  if (chip === null) {
    return <RowChipLane />;
  }
  if (typeof chip === "object") {
    return (
      <RowChipLane>
        <span
          className={cn(CHIP, "border border-edge border-dashed text-ink")}
          data-design="row-chip"
        >
          {plural(chip.count, "gap")}
        </span>
      </RowChipLane>
    );
  }
  const { Glyph, label, look, weight } = CHIPS[chip];
  return (
    <RowChipLane>
      <span className={cn(CHIP, look)} data-design="row-chip">
        <Glyph aria-hidden className="size-2.5" weight={weight} />
        {label}
      </span>
    </RowChipLane>
  );
}
