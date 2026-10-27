import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/popover";
import { FLOATING_SURFACE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { recordEmoji, useFrequentEmoji } from "@/chat/frequent-emoji";
import {
  isTarget,
  type MessageTarget,
  targetKey,
} from "@/chat/message-ui-store";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  CommentIcon,
  ForwardIcon,
  ReactIcon,
} from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import { MessageSourceMark } from "@/components/chat/chat-source-mark";
import { EmojiGlyph } from "@/components/chat/emoji-glyph";
import { EmojiPicker, PICKER_SURFACE } from "@/components/chat/emoji-picker";
import {
  setOverlay,
  useMessageActions,
  useOverlay,
} from "@/components/chat/message-actions-context";
import { MessageMenu } from "@/components/chat/message-menu";
import { SaveLaterButton } from "@/components/chat/save-later-button";

const QUICK = 3;

const BUTTON =
  "flex size-7 shrink-0 items-center justify-center rounded-sm text-icon outline-none hover:bg-chip hover:text-ink focus-visible:bg-chip aria-expanded:bg-alpha-8 aria-expanded:text-ink [&>svg]:size-3.75";

export function MessageHoverBar({
  target,
}: {
  readonly target: MessageTarget;
}) {
  const value = useMessageActions();
  const { me } = useChatDirectory();
  const frequent = useFrequentEmoji();
  const overlay = useOverlay(value?.store, targetKey(target));
  if (value === null) {
    return null;
  }
  const { actions, store } = value;
  const { message, place } = target;
  const react = (name: string) => {
    recordEmoji(name);
    const mine = message.reactions.some(
      (reaction) =>
        reaction.emoji === name &&
        me !== null &&
        reaction.memberIds.includes(me)
    );
    actions.react(message, name, !mine);
    if (isTarget(store.get().active, targetKey(target))) {
      store.set({ active: null });
    }
  };
  const canReplyHere = place === "stream" && message.deletedAt === null;
  return (
    <div
      className={cn(
        FLOATING_SURFACE,
        "absolute -top-4 right-6 z-10 flex h-8.5 items-center gap-0.5 rounded-[9px] p-0.75"
      )}
      data-hover-bar
    >
      {frequent.slice(0, QUICK).map((name) => (
        <button
          aria-label={`React with :${name}:`}
          className={cn(BUTTON, "text-message leading-4.5 [&_img]:size-3.75")}
          key={name}
          onClick={() => react(name)}
          type="button"
        >
          <EmojiGlyph name={name} />
        </button>
      ))}
      <Popover
        onOpenChange={(open) => setOverlay(store, target, "picker", open)}
        open={overlay === "picker"}
      >
        <PopoverTrigger aria-label="Add reaction" className={BUTTON}>
          <ReactIcon />
        </PopoverTrigger>
        <PopoverContent align="end" className={PICKER_SURFACE}>
          <EmojiPicker onPick={react} />
        </PopoverContent>
      </Popover>
      <span className="mx-0.75 h-4 w-px shrink-0 bg-border" />
      {canReplyHere ? (
        <ChatLink
          aria-label="Reply in thread"
          className={BUTTON}
          to={{
            kind: "conversation",
            conversationId: message.conversationId,
            threadId: message.thread?.rootId ?? message.id,
          }}
        >
          <CommentIcon />
        </ChatLink>
      ) : null}
      <button
        aria-label="Forward message"
        className={BUTTON}
        onClick={() => setOverlay(store, target, "forward", true)}
        type="button"
      >
        <ForwardIcon />
      </button>
      {message.deletedAt === null ? (
        <SaveLaterButton className={BUTTON} message={message} />
      ) : null}
      {message.deletedAt === null ? (
        <MessageSourceMark
          className={BUTTON}
          onOpen={() => actions.openInProvider(message)}
        />
      ) : null}
      <MessageMenu
        actions={actions}
        open={overlay === "menu"}
        store={store}
        target={target}
        triggerClassName={BUTTON}
      />
    </div>
  );
}
