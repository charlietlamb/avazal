import { Badge } from "@avazal/ui/components/badge/badge";
import { List } from "@avazal/ui/components/list/list";
import { cn } from "@avazal/ui/lib/utils";
import { memo } from "react";
import {
  type ActivityRowModel,
  isThreadReply,
} from "@/chat/activity/activity-rows";
import { firstButtons } from "@/chat/app-content/app-content";
import { appBlocksOf } from "@/chat/app-content/decoders";
import { activityTime } from "@/chat/chat-time";
import { memberSpeaker, speakerOf } from "@/chat/directory/chat-directory";
import { ActivityAppActions } from "@/components/chat/activity/activity-app-actions";
import { ActivityDoneButton } from "@/components/chat/activity/activity-done-button";
import { ActivityMarkRead } from "@/components/chat/activity/activity-mark-read";
import { ActivityPlace } from "@/components/chat/activity/activity-place";
import { ChatLink } from "@/components/chat/chat-link";
import { META_LANE, NAME_LANE, PLACE_LANE } from "@/components/chat/list-lanes";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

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
    <List.Row>
      <List.RowLink
        aria-label={`${speaker.name}: ${row.preview}`}
        render={<ChatLink to={row.target} />}
      />
      <List.Mark>{row.unread ? <Badge variant="dot" /> : null}</List.Mark>
      <ChatAvatar size="xs" speaker={speaker} />
      <List.Lane
        className={cn(
          NAME_LANE,
          row.unread ? "text-ink" : "text-ink-secondary"
        )}
      >
        <span className="truncate">{speaker.name}</span>
      </List.Lane>
      <List.Lane className={PLACE_LANE}>
        <ActivityPlace
          conversation={row.conversation}
          thread={isThreadReply(row.item)}
        />
      </List.Lane>
      <List.Text className={previewTone(row.unread, actions !== null)}>
        <span>{row.preview}</span>
      </List.Text>
      {actions === null ? (
        <List.Actions className={ACTIONS_LANE}>
          {row.unread ? <ActivityMarkRead item={row.item} /> : null}
          <ActivityDoneButton onDone={() => onDone(row, speaker.name)} />
        </List.Actions>
      ) : (
        <List.Actions className={ACTIONS_LANE} reveal="always">
          <ActivityAppActions actions={actions} />
        </List.Actions>
      )}
      <List.Meta className={META_LANE}>
        <time dateTime={row.item.at.toISOString()}>
          {activityTime(row.item.at, now)}
        </time>
      </List.Meta>
    </List.Row>
  );
});
