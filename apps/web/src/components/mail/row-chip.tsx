import { cn } from "@avazal/ui/lib/utils";
import type { RowChip as Chip, ChipTone } from "@/mail/row-chip";

const TONES: Record<ChipTone, string> = {
  ai: "bg-chip-ai text-chip-ai-ink",
  waiting: "bg-chip-waiting text-chip-waiting-ink",
  attention: "bg-attention-surface text-attention",
  neutral: "bg-chip text-ink-muted",
};

export function RowChip({ chip }: { readonly chip: Chip | null }) {
  if (chip === null) {
    return null;
  }
  return (
    <span
      className={cn(
        "flex h-[18px] shrink-0 items-center rounded-[4px] px-1.5 font-medium text-[11px] leading-[14px]",
        TONES[chip.tone]
      )}
      data-design="row-chip"
    >
      {chip.label}
    </span>
  );
}
