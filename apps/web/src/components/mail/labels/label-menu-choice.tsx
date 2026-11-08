import type { SmartLabel, ThreadDetail } from "@avazal/schema/mail/ai";
import { DropdownMenuCheckboxItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { LabelMenuFace } from "@/components/mail/labels/label-menu-face";
import { useMailActions } from "@/mail/threads/mail-actions";
import { overrideMode } from "@/mail/threads/thread-labels";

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
      <LabelMenuFace label={label} />
      {mode ? (
        <span className="text-ink-faint text-xs leading-4">
          {MODE_COPY[mode]}
        </span>
      ) : null}
    </DropdownMenuCheckboxItem>
  );
}
