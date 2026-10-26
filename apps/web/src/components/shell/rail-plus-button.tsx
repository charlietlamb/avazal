import { PlusIcon } from "@/components/mail/nav-icons";
import { RailTooltip } from "@/components/shell/rail-tooltip";

export function RailPlusButton({
  label,
  onClick,
}: {
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <RailTooltip
      content={label}
      trigger={
        <button
          aria-label={label}
          className="flex size-7 items-center justify-center rounded-full bg-chip text-icon outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring/30"
          onClick={onClick}
          type="button"
        >
          <PlusIcon className="size-3.5" />
        </button>
      }
    />
  );
}
