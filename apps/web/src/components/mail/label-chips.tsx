import type { SmartLabel } from "@avazal/schema/mail-ai";
import { TagIcon } from "@phosphor-icons/react";
import { LabelDot } from "@/components/mail/label-dot";

const CHIP =
  "flex h-[22px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[5px] px-2 text-ink-secondary text-xs leading-4 shadow-[inset_0_0_0_1px_var(--ring-line)] transition-colors group-hover/labels:bg-selected group-data-popup-open/labels:bg-selected";

export function LabelChips({
  labels,
}: {
  readonly labels: readonly SmartLabel[];
}) {
  if (labels.length === 0) {
    return (
      <span className={CHIP}>
        <TagIcon className="-mx-0.5 size-3.5 text-icon" />
        Label
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1">
      {labels.map((label) => (
        <span className={CHIP} key={label.id}>
          <LabelDot className="size-1.5" color={label.color} />
          {label.name}
        </span>
      ))}
    </span>
  );
}
