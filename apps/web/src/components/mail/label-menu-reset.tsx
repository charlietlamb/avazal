import type { SmartLabel, ThreadDetail } from "@avazal/schema/mail-ai";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@avazal/ui/components/dropdown-menu";
import { LabelDot } from "@/components/mail/label-dot";
import { useMailActions } from "@/mail/mail-actions";
import { overrideMode } from "@/mail/thread-labels";

export function LabelMenuReset({
  detail,
  labels,
}: {
  readonly detail: ThreadDetail;
  readonly labels: readonly SmartLabel[];
}) {
  const { setLabel } = useMailActions();
  const forced = labels.filter(
    (label) => overrideMode(detail, label.id) !== null
  );
  if (forced.length === 0) {
    return null;
  }
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <p className="px-2 pt-1 pb-1.5 text-ink-faint text-xs leading-4">
          Let Avazal decide
        </p>
        {forced.map((label) => (
          <DropdownMenuItem
            key={label.id}
            onClick={() => setLabel(detail, label.id, null)}
          >
            <span className="flex size-4 items-center justify-center">
              <LabelDot color={label.color} />
            </span>
            <span className="flex-1 truncate">{label.name}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuGroup>
    </>
  );
}
