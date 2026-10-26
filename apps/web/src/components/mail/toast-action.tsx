import { Kbd } from "@avazal/ui/components/ui/kbd";
import { cn } from "@avazal/ui/lib/utils";

export interface ToastActionSpec {
  readonly keyHint?: string;
  readonly label: string;
  readonly onClick: () => void;
}

export function ToastAction({ keyHint, label, onClick }: ToastActionSpec) {
  return (
    <button
      className={cn(
        "flex h-7 shrink-0 items-center gap-1.5 rounded-sm text-ink-secondary text-label leading-4 outline-none hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/30",
        keyHint === undefined ? "px-2" : "pr-1.5 pl-2"
      )}
      onClick={onClick}
      type="button"
    >
      {label}
      {keyHint === undefined ? null : <Kbd>{keyHint}</Kbd>}
    </button>
  );
}
