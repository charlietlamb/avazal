import type { OwedItem } from "@avazal/schema/assistant/owed";
import { Button } from "@avazal/ui/components/buttons/button";
import { List } from "@avazal/ui/components/list/list";
import { DateTime } from "effect";
import { conversationWithId } from "@/chat/directory/chat-directory";
import { draftAge } from "@/chat/saved/saved-time";
import { CheckIcon, HashIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationIcon } from "@/components/chat/conversation/conversation-icon";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { OwedSnoozeMenu } from "@/components/chat/owed/owed-snooze-menu";
import {
  claimable,
  owedNote,
  owedSpeaker,
  owedTarget,
} from "@/components/chat/owed/owed-view";
import type { OwedActions } from "@/components/chat/owed/use-owed-actions";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { browserTimeZone } from "@/lib/browser-time-zone";

export function OwedRow({
  actions,
  item,
}: {
  readonly actions: OwedActions;
  readonly item: OwedItem;
}) {
  const { conversations, now } = useChatDirectory();
  const target = owedTarget(item);
  const conversation =
    target === null
      ? undefined
      : conversationWithId(conversations, target.conversationId);
  const speaker = owedSpeaker(item);
  return (
    <List.Swap>
      <List.Row className="h-11 items-center py-0" data-design="owed-row">
        {target === null ? null : (
          <List.RowLink
            aria-label={`Open ask from ${item.author.name}`}
            render={<ChatLink to={target} />}
          />
        )}
        <ChatAvatar size="sm" speaker={speaker} />
        <span className="w-42 shrink-0 truncate font-medium text-ink text-label">
          {item.author.name}
        </span>
        <span className="flex w-44 shrink-0">
          <span className="inset-ring inset-ring-hairline flex h-4.5 min-w-0 items-center gap-1 rounded-item bg-chip pr-1.5 pl-1.25 text-ink-muted text-micro">
            {conversation === undefined ? (
              <HashIcon className="size-2.5 shrink-0 text-icon" />
            ) : (
              <ConversationIcon
                className="size-2.5 shrink-0 text-icon"
                conversation={conversation}
              />
            )}
            <span className="truncate font-medium">
              {item.conversationName}
            </span>
          </span>
        </span>
        <List.Content className="truncate text-ink-muted text-label">
          {item.preview}
        </List.Content>
        <List.Meta className="w-40 text-left text-ink-faint">
          {owedNote(item)}
        </List.Meta>
        <List.Meta className="w-20">
          {draftAge(DateTime.toDateUtc(item.askedAt), now, browserTimeZone())}
        </List.Meta>
        <List.Actions className="gap-0.5 group-has-data-popup-open/row:flex">
          {claimable(item) ? (
            <Button
              disabled={actions.claiming(item.ref)}
              onClick={() => actions.claim(item.ref)}
              size="compact-sm"
              type="button"
              variant="hairline"
            >
              Claim
            </Button>
          ) : null}
          <OwedSnoozeMenu
            onSnooze={(until) => actions.snooze(item.ref, until)}
          />
          <Button
            onClick={() => actions.mark(item.ref, "done")}
            size="compact-sm"
            type="button"
            variant="ghost"
          >
            <CheckIcon />
            Done
          </Button>
          <Button
            onClick={() => actions.mark(item.ref, "not_mine")}
            size="compact-sm"
            type="button"
            variant="quiet"
          >
            Not mine
          </Button>
          <Button
            onClick={() => actions.mark(item.ref, "not_ask")}
            size="compact-sm"
            type="button"
            variant="quiet"
          >
            Not an ask
          </Button>
        </List.Actions>
      </List.Row>
    </List.Swap>
  );
}
