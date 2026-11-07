import type { ThreadDetail, ThreadRow } from "@avazal/schema/mail/ai";
import { TAB_CHIP, TabChipFace } from "@/components/mail/tab-chip-face";
import { TabMoveMenu } from "@/components/mail/tab-move-menu";

export function TabChipMenu({
  detail,
  row,
}: {
  readonly detail: ThreadDetail | null;
  readonly row: ThreadRow | null;
}) {
  if (row === null) {
    return null;
  }
  return detail === null ? (
    <span className={TAB_CHIP} data-design="tab-chip">
      <TabChipFace row={row} />
    </span>
  ) : (
    <TabMoveMenu detail={detail} />
  );
}
