import type { ReactNode } from "react";
import type { Glyph } from "@/ledger/components/icon/glyph";

interface ToolbarFilterOption {
  readonly icon: ReactNode;
  readonly label: string;
  readonly value: string;
}

export interface ToolbarFilter {
  readonly glyph: Glyph;
  readonly label: string;
  readonly onClear: () => void;
  readonly onToggle: (value: string) => void;
  readonly options: readonly ToolbarFilterOption[];
  readonly searchLabel: string;
  readonly values: readonly string[];
}

export const FILTER_POPUP =
  "flex w-55 flex-col rounded-lg font-display shadow-[inset_0_0_0_0.5px_var(--color-edge),0_16px_40px_#00000073]";

export const filterSummary = (filter: ToolbarFilter) =>
  filter.values
    .map(
      (value) =>
        filter.options.find((option) => option.value === value)?.label ?? value
    )
    .join(", ");
