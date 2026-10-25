import { cn } from "@avazal/ui/lib/utils";
import { TickIcon } from "@/components/chat/composer/composer-icons";

export function AlsoSendRow({
  checked,
  label,
  onToggle,
}: {
  readonly checked: boolean;
  readonly label: string;
  readonly onToggle: () => void;
}) {
  return (
    <label className="flex h-6 w-fit cursor-pointer select-none items-center gap-2 px-2 text-ink-secondary text-xs">
      <input
        checked={checked}
        className="peer sr-only"
        onChange={onToggle}
        onMouseDown={(event) => event.preventDefault()}
        type="checkbox"
      />
      <span
        aria-hidden
        className={cn(
          "flex size-3.5 shrink-0 items-center justify-center rounded-sm ring-1 ring-inset transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ring/40",
          checked ? "bg-ink text-background ring-ink" : "ring-edge"
        )}
      >
        {checked ? <TickIcon height={10} strokeWidth="2.2" width={10} /> : null}
      </span>
      {label}
    </label>
  );
}
