import { ChipCloseGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import type { ReactNode } from "react";
import { ChipPill } from "@/components/pills/chip-pill";

export function RemovablePill({
  children,
  label,
  lead,
  onRemove,
}: {
  readonly children: ReactNode;
  readonly label: string;
  readonly lead?: ReactNode;
  readonly onRemove: () => void;
}) {
  return (
    <ChipPill
      className="pr-0.5"
      lead={lead}
      trail={
        <button
          aria-label={`Remove ${label}`}
          className="flex size-4 shrink-0 items-center justify-center rounded-xs text-ink-subtle outline-none hover:text-ink-secondary focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
          onClick={onRemove}
          type="button"
        >
          <ChipCloseGlyph className="size-2.75" />
        </button>
      }
    >
      {children}
    </ChipPill>
  );
}
