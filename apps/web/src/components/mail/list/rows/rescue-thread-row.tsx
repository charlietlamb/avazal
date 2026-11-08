import { List } from "@avazal/ui/components/list/list";
import { memo } from "react";
import { NotSpamAction } from "@/components/mail/labels/not-spam-action";
import { RescueDot } from "@/components/mail/list/rows/rescue-dot";
import { RowTime } from "@/components/mail/list/rows/row-time";
import { ThreadMailRow } from "@/components/mail/list/rows/thread-mail-row";
import { rowTime } from "@/mail/mail-time";
import type { ThreadRowProps } from "@/mail/threads/thread-row-props";

export const RescueThreadRow = memo(function RescueThreadRow({
  now,
  photo,
  thread,
}: ThreadRowProps) {
  return (
    <ThreadMailRow
      leading={<RescueDot unread={thread.unread} />}
      photo={photo}
      thread={thread}
    >
      <List.Swap>
        <RowTime className="group-data-resting/row:hidden">
          {rowTime(thread.lastMessageAt, now)}
        </RowTime>
        <NotSpamAction id={thread.id} />
      </List.Swap>
    </ThreadMailRow>
  );
});
