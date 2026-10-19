import type { SmartLabel, ThreadDetail } from "@avazal/schema/mail-ai";
import { DropdownMenuCheckboxItem } from "@avazal/ui/components/dropdown-menu";
import { LabelDot } from "@/components/mail/label-dot";
import { useMailActions } from "@/mail/mail-actions";
import { overrideMode } from "@/mail/thread-labels";

const MODE_COPY = { always: "Always", never: "Never" } as const;

export function LabelMenuChoice({
  detail,
  label,
}: {
  readonly detail: ThreadDetail;
  readonly label: SmartLabel;
}) {
  const { setLabel } = useMailActions();
  const mode = overrideMode(detail, label.id);
  return (
    <DropdownMenuCheckboxItem
      checked={detail.thread.labels.includes(label.id)}
      onCheckedChange={(checked) => setLabel(detail, label.id, checked)}
    >
      <span className="flex size-4 items-center justify-center">
        <LabelDot color={label.color} />
      </span>
      <span className="flex-1 truncate">{label.name}</span>
      {mode ? (
        <span className="text-ink-faint text-xs leading-4">
          {MODE_COPY[mode]}
        </span>
      ) : null}
    </DropdownMenuCheckboxItem>
  );
}
