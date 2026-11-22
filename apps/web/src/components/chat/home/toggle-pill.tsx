import { CheckIcon } from "@avazal/ui/components/icons/menu-icons";
import { Pill } from "@avazal/ui/components/pill/pill";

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
