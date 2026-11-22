import { cn } from "@avazal/ui/lib/utils";

export function DemoRow({
  label,
  hint,
  disabled,
  onFire,
}: {
  readonly label: string;
  readonly hint: string;
  readonly disabled: boolean;
  readonly onFire: () => void;
}) {
  return (
    <button
      className={cn(
        "flex h-7 w-full items-center gap-3 rounded-control px-2 text-left text-ink-menu text-label outline-none",
        "hover:bg-menu-selected focus-visible:bg-menu-selected disabled:opacity-50"
      )}
      disabled={disabled}
      onClick={onFire}
      type="button"
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="shrink-0 text-ink-subtle text-xs">{hint}</span>
    </button>
  );
}
