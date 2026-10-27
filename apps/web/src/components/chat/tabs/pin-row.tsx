import type { ChatMessage } from "@avazal/schema/chat-message";
import { plainText } from "@avazal/schema/chat-rich-text";
import { List } from "@avazal/ui/components/list";
import { buttonVariants } from "@avazal/ui/lib/button-variants";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { weekStamp } from "@avazal/ui/lib/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { speakerOf } from "@/chat/chat-directory";
import type { ChatView } from "@/chat/chat-view";
import { shortcodeText } from "@/chat/emoji";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { FileIcon, PinIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import { useMessageActions } from "@/components/chat/message-actions-context";

const JUMP = cn(buttonVariants({ size: "mail-sm", variant: "line" }), "h-6");

const UNPIN = `flex size-6 items-center justify-center rounded-sm text-icon outline-none hover:bg-alpha-8 hover:text-ink-secondary ${FOCUS_RING} [&_svg]:size-3.5`;

const replyRoot = (message: ChatMessage) => {
  const rootId = message.thread?.rootId ?? null;
  return rootId === message.id ? null : rootId;
};

export function PinRow({ message }: { readonly message: ChatMessage }) {
  const { members, now } = useChatDirectory();
  const value = useMessageActions();
  const speaker = speakerOf(message.author, members);
  const preview = shortcodeText(plainText(message.content));
  const target: ChatView = {
    kind: "conversation",
    conversationId: message.conversationId,
    threadId: replyRoot(message),
  };
  return (
    <List.Row>
      <List.RowLink
        aria-label={`${speaker.name}: ${preview}`}
        render={<ChatLink to={target} />}
      />
      <List.Lane className="w-40">
        <ChatAvatar size="xs" speaker={speaker} />
        <span className="truncate font-medium text-ink-menu text-label leading-4.5">
          {speaker.name}
        </span>
      </List.Lane>
      <List.Text className="flex items-center gap-1.5">
        {message.files.length > 0 ? (
          <FileIcon className="size-3.25 shrink-0 text-ink-faint" />
        ) : null}
        <span className="truncate">{preview || message.files.at(0)?.name}</span>
      </List.Text>
      <List.Meta className="w-20">{weekStamp(message.sentAt, now)}</List.Meta>
      <List.Actions className="w-30">
        <ChatLink className={JUMP} to={target}>
          Jump to
        </ChatLink>
        <button
          aria-label="Unpin"
          className={UNPIN}
          onClick={() => value?.actions.pin(message, false)}
          type="button"
        >
          <PinIcon />
        </button>
      </List.Actions>
    </List.Row>
  );
}
