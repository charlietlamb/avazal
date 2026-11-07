import { Pill } from "@avazal/ui/components/pill/pill";
import { CheckIcon } from "@/components/icons/app-icons";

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
    <Pill on={on} onClick={() => onChange(!on)} variant="toggle">
      {on ? (
        <CheckIcon className="size-2.75 shrink-0 text-ink-secondary" />
      ) : null}
      {label}
    </Pill>
  );
}
