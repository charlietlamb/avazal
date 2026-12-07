import { StateIcon } from "@/ledger/components/state-icon/state-icon";
import type { WorkState } from "@/ledger/components/state-icon/work-state";

export function ActivityChip({
  label,
  state,
}: {
  readonly label: string;
  readonly state?: WorkState;
}) {
  return (
    <span className="flex h-5 shrink-0 items-center gap-1.25 rounded-sm bg-alpha-4 px-1.5 shadow-[inset_0_0_0_1px_var(--color-border)]">
      {state && <StateIcon className="-ml-0.5" state={state} />}
      <span className="whitespace-pre font-medium text-ink-body text-xs/4">
        {label}
      </span>
    </span>
  );
}
