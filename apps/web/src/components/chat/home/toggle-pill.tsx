import { PILL, PILL_ON } from "@avazal/ui/lib/pill";
import { cn } from "@avazal/ui/lib/utils";
import { CheckIcon } from "@/components/mail/nav-icons";

export function TogglePill({
  label,
  on,
  onChange,
}: {
  readonly label: string;
  readonly on: boolean;
  readonly onChange: (on: boolean) => void;
}) {
  return (
    <button
      aria-pressed={on}
      className={cn(PILL, on && PILL_ON)}
      onClick={() => onChange(!on)}
      type="button"
    >
      {on ? (
        <CheckIcon className="size-2.75 shrink-0 text-ink-secondary" />
      ) : null}
      {label}
    </button>
  );
}
