import type { SmartLabel } from "@avazal/schema/mail-ai";
import { LabelDot } from "@/components/mail/label-dot";

export function LabelListItem({
  label,
  onSelect,
  selected,
}: {
  readonly label: SmartLabel;
  readonly onSelect: () => void;
  readonly selected: boolean;
}) {
  return (
    <button
      aria-current={selected ? "true" : undefined}
      className="flex w-full flex-col gap-[3px] rounded-lg px-2.5 py-2.5 text-left transition-colors duration-100 hover:bg-selected/60 aria-[current=true]:bg-selected"
      onClick={onSelect}
      type="button"
    >
      <span className="flex items-center gap-2.5">
        <LabelDot color={label.color} />
        <span className="truncate font-medium text-[13px] text-ink leading-4">
          {label.name}
        </span>
      </span>
      <span className="line-clamp-2 pl-[17px] text-ink-faint text-xs leading-4">
        {label.description}
      </span>
    </button>
  );
}
