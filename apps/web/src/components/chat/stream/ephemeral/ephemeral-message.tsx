import type { ConversationId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { SlackEphemeral } from "@avazal/schema/desktop/slack/slack-command-requests";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { useEphemeralPress } from "@/chat/commands/slack-commands";
import { dismissEphemeral } from "@/chat/commands/slack-ephemerals";
import { useChatDisplay } from "@/chat/view/chat-display";
import { AppPressContext } from "@/components/chat/blocks/block-actions";
import { streamInset } from "@/components/chat/message/layout/message-inset";
import { Message } from "@/components/chat/message/message";
import { CloseIcon } from "@/components/icons/app-icons";

const chatMessage = (
  conversationId: ConversationId,
  { message }: SlackEphemeral
): ChatMessage => ({
  ...message,
  conversationId,
  thread: null,
  files: [],
  reactions: [],
  pinned: false,
  deletedAt: null,
});

export function EphemeralMessage({
  conversationId,
  ephemeral,
}: {
  readonly conversationId: ConversationId;
  readonly ephemeral: SlackEphemeral;
}) {
  const compact = useChatDisplay().density === "compact";
  const press = useEphemeralPress(ephemeral);
  return (
    <AppPressContext value={press}>
      <div data-ephemeral="">
        <Message
          message={chatMessage(conversationId, ephemeral)}
          place="stream"
        >
          <Message.Row
            className={streamInset({
              compact,
              continued: false,
              grouped: false,
            })}
          >
            <Message.Avatar />
            <Message.Content>
              <Message.Header>
                <Message.Author />
                <span className="text-ink-faint text-xs">
                  Only visible to you
                </span>
              </Message.Header>
              <Message.Body />
            </Message.Content>
            <IconButton
              aria-label="Dismiss"
              className="self-start [&_svg]:size-3.5"
              onClick={() => dismissEphemeral(ephemeral)}
              size="sm"
              variant="toolbar"
            >
              <CloseIcon />
            </IconButton>
          </Message.Row>
        </Message>
      </div>
    </AppPressContext>
  );
}
