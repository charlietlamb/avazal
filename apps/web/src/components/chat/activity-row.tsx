import {
  ListRow,
  RowActions,
  RowLane,
  RowMark,
  RowMeta,
  RowText,
} from "@avazal/ui/components/list-row";
import { cn } from "@avazal/ui/lib/utils";
import { memo } from "react";
import { type ActivityRowModel, isThreadReply } from "@/chat/activity-rows";
import { firstButtons } from "@/chat/app-content/app-content";
import { appBlocksOf } from "@/chat/app-content/decoders";
import { memberSpeaker, speakerOf } from "@/chat/chat-directory";
import { activityTime } from "@/chat/chat-time";
import { ActivityAppActions } from "@/components/chat/activity-app-actions";
import { ActivityDoneButton } from "@/components/chat/activity-done-button";
import { ActivityMarkRead } from "@/components/chat/activity-mark-read";
import { ActivityPlace } from "@/components/chat/activity-place";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { RowLink } from "@/components/chat/home/row-link";

const ACTIONS_LANE = "w-72.5 max-xl:hidden";

const previewTone = (unread: boolean, actionable: boolean): string => {
  if (!unread) {
    return "text-ink-muted";
  }
  return actionable ? "text-ink" : "text-ink-secondary";
};

export const ActivityRow = memo(function ActivityRow({
  onDone,
  row,
}: {
  readonly onDone: (row: ActivityRowModel, label: string) => void;
  readonly row: ActivityRowModel;
}) {
  const { members, now } = useChatDirectory();
  const speaker =
    row.item.kind === "reaction" && row.item.actorId !== null
      ? memberSpeaker(members, row.item.actorId)
      : speakerOf(row.item.message.author, members);
  const actions = firstButtons(appBlocksOf(row.item.message));
  return (
    <ListRow>
      <RowLink label={`${speaker.name}: ${row.preview}`} to={row.target} />
      <RowMark unread={row.unread} />
      <ChatAvatar size="xs" speaker={speaker} />
      <RowLane
        className={cn(
          "w-30 font-medium text-label leading-4.5",
          row.unread ? "text-ink" : "text-ink-secondary"
        )}
      >
        <span className="truncate">{speaker.name}</span>
      </RowLane>
      <RowLane className="w-32.5 gap-1 font-medium text-ink-faint text-xs">
        <ActivityPlace
          conversation={row.conversation}
          thread={isThreadReply(row.item)}
        />
      </RowLane>
      <RowText className={previewTone(row.unread, actions !== null)}>
        {row.preview}
      </RowText>
      {actions === null ? (
        <RowActions className={ACTIONS_LANE}>
          {row.unread ? <ActivityMarkRead item={row.item} /> : null}
          <ActivityDoneButton onDone={() => onDone(row, speaker.name)} />
        </RowActions>
      ) : (
        <RowActions always className={ACTIONS_LANE}>
          <ActivityAppActions actions={actions} />
        </RowActions>
      )}
      <RowMeta className="w-16">
        <time dateTime={row.item.at.toISOString()}>
          {activityTime(row.item.at, now)}
        </time>
      </RowMeta>
    </ListRow>
  );
});
