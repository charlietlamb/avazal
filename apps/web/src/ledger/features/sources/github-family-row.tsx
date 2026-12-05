import { cn } from "@avazal/ui/lib/utils";
import { Checkbox } from "@base-ui/react/checkbox";
import type { ReactNode } from "react";
import {
  chevronDownGlyph,
  chevronRightGlyph,
} from "@/ledger/components/icon/glyphs/common-glyphs";
import { checkGlyph } from "@/ledger/components/icon/glyphs/log-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import type { FamilyInfo } from "@/ledger/features/sources/github-families";

export function GitHubFamilyRow({
  family,
  enabled,
  summary,
  open,
  disabled,
  onEnabledChange,
  onOpenChange,
  children,
}: {
  readonly family: FamilyInfo;
  readonly enabled: boolean;
  readonly summary: string;
  readonly open: boolean;
  readonly disabled: boolean;
  readonly onEnabledChange: (enabled: boolean) => void;
  readonly onOpenChange: (open: boolean) => void;
  readonly children: ReactNode;
}) {
  const expanded = open && enabled;
  const panel = `github-family-${family.key}`;
  return (
    <div className="flex flex-col">
      <div className="group/row flex h-9 shrink-0 items-center rounded-md hover:bg-alpha-4">
        <Checkbox.Root
          aria-label={family.label}
          checked={enabled}
          className="group flex h-9 shrink-0 cursor-default items-center pr-2.5 pl-2 outline-none"
          disabled={disabled}
          onCheckedChange={onEnabledChange}
        >
          <span className="flex size-3.5 shrink-0 items-center justify-center rounded-xs text-panel shadow-[inset_0_0_0_1px_var(--color-edge)] group-focus-visible:shadow-[0_0_0_1px_var(--color-ink)] group-data-checked:bg-ink group-data-checked:shadow-none">
            <Checkbox.Indicator className="flex">
              <Icon glyph={checkGlyph} size={10} />
            </Checkbox.Indicator>
          </span>
        </Checkbox.Root>
        <button
          aria-controls={panel}
          aria-expanded={expanded}
          className="flex h-9 min-w-0 grow cursor-default items-center gap-2.5 pr-2 outline-none focus-visible:bg-alpha-4 disabled:cursor-default"
          disabled={!enabled}
          onClick={() => onOpenChange(!open)}
          type="button"
        >
          <Icon className="text-icon" glyph={family.glyph} size={14} />
          <span
            className={cn(
              "min-w-0 truncate text-label/4.5",
              enabled ? "font-medium text-ink" : "text-ink-muted"
            )}
          >
            {family.label}
          </span>
          <span className="ml-auto shrink-0 text-ink-faint text-xs/4">
            {summary}
          </span>
          <Icon
            className="text-icon"
            glyph={expanded ? chevronDownGlyph : chevronRightGlyph}
            size={12}
          />
        </button>
      </div>
      {expanded ? <div id={panel}>{children}</div> : null}
    </div>
  );
}
