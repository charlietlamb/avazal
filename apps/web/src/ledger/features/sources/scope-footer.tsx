import { Button } from "@/ledger/components/controls/button";

export function ScopeFooter({
  count,
  total,
  confirmLabel,
  disabled,
  onLater,
  onConfirm,
}: {
  readonly count: number;
  readonly total: number;
  readonly confirmLabel: string;
  readonly disabled: boolean;
  readonly onLater: () => void;
  readonly onConfirm: () => void;
}) {
  return (
    <div className="flex items-center gap-2 border-border-subtle border-t pt-3">
      <div className="grow text-ink-faint text-xs/4">
        {count} of {total}
      </div>
      <Button onClick={onLater} variant="ghost">
        Later
      </Button>
      <Button disabled={disabled} onClick={onConfirm} variant="primary">
        {confirmLabel}
      </Button>
    </div>
  );
}
