import { cn } from "@avazal/ui/lib/utils";
import { Checkbox } from "@base-ui/react/checkbox";
import {
  ScopeCheck,
  scopeRowClass,
} from "@/ledger/features/sources/scope-check";
import type { BulkCheck } from "@/ledger/features/sources/scope-selection";

export function ScopeBulkRow({
  check,
  label,
  meta,
  disabled,
  dense,
  onToggle,
}: {
  readonly check: BulkCheck;
  readonly label: string;
  readonly meta: string;
  readonly disabled: boolean;
  readonly dense: boolean;
  readonly onToggle: (selected: boolean) => void;
}) {
  return (
    <Checkbox.Root
      checked={check === "all"}
      className={cn(
        scopeRowClass(dense),
        "rounded-b-none border-border-subtle border-b"
      )}
      disabled={disabled}
      indeterminate={check === "some"}
      onCheckedChange={() => onToggle(check !== "all")}
    >
      <ScopeCheck check={check} />
      <span className="min-w-0 truncate font-medium text-ink text-label/4.5">
        {label}
      </span>
      <span className="ml-auto shrink-0 text-ink-faint text-xs/4">{meta}</span>
    </Checkbox.Root>
  );
}
