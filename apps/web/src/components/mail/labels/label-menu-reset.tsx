import type { SmartLabel, ThreadDetail } from "@avazal/schema/mail/ai";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_NOTE } from "@avazal/ui/lib/popup";
import { LabelMenuFace } from "@/components/mail/labels/label-menu-face";
import { useMailActions } from "@/mail/threads/mail-actions";
import { overrideMode } from "@/mail/threads/thread-labels";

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
        <p className={MENU_NOTE}>Let Avazal decide</p>
        {forced.map((label) => (
          <DropdownMenuItem
            key={label.id}
            onClick={() => setLabel(detail, label.id, null)}
          >
            <LabelMenuFace label={label} />
          </DropdownMenuItem>
        ))}
      </DropdownMenuGroup>
    </>
  );
}
