import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/popover";
import { FLOATING_SURFACE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { recordEmoji, useFrequentEmoji } from "@/chat/frequent-emoji";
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
import { HOVER_BAR_BUTTON } from "@/components/chat/message/hover-bar-button";
import { useMessage } from "@/components/chat/message/message-context";
import { MessageMoreMenu } from "@/components/chat/message-menu/message-more-menu";
import { SaveLaterButton } from "@/components/chat/save-later-button";

const QUICK = 3;

export function MessageHoverBar() {
  const { actions, state } = useMessage();
  const { me } = useChatDirectory();
  const frequent = useFrequentEmoji();
  if (state.bar === "hidden" || actions === null) {
    return null;
  }
  const { message, target } = state;
  const reactedWith = (name: string) =>
    message.reactions.some(
      (reaction) =>
        reaction.emoji === name &&
        me !== null &&
        reaction.memberIds.includes(me)
    );
  const toggle = (name: string) => {
    recordEmoji(name);
    actions.api.react(message, name, !reactedWith(name));
    actions.closeOverlay();
  };
  const add = (name: string) => {
    recordEmoji(name);
    if (!reactedWith(name)) {
      actions.api.react(message, name, true);
    }
    actions.closeOverlay();
  };
  const canReplyHere = target.place === "stream" && message.deletedAt === null;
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
          className={cn(
            HOVER_BAR_BUTTON,
            "text-message leading-4.5 [&_img]:size-3.75"
          )}
          key={name}
          onClick={() => toggle(name)}
          type="button"
        >
          <EmojiGlyph name={name} />
        </button>
      ))}
      <Popover
        onOpenChange={(open) => actions.setOverlay("picker", open)}
        open={state.overlay === "picker"}
      >
        <PopoverTrigger aria-label="Add reaction" className={HOVER_BAR_BUTTON}>
          <ReactIcon />
        </PopoverTrigger>
        <PopoverContent align="end" className={PICKER_SURFACE}>
          <EmojiPicker onPick={add} />
        </PopoverContent>
      </Popover>
      <span className="mx-0.75 h-4 w-px shrink-0 bg-border" />
      {canReplyHere ? (
        <ChatLink
          aria-label="Reply in thread"
          className={HOVER_BAR_BUTTON}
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
        className={HOVER_BAR_BUTTON}
        onClick={() => actions.setOverlay("forward", true)}
        type="button"
      >
        <ForwardIcon />
      </button>
      {message.deletedAt === null ? (
        <SaveLaterButton className={HOVER_BAR_BUTTON} message={message} />
      ) : null}
      {message.deletedAt === null ? (
        <MessageSourceMark
          className={HOVER_BAR_BUTTON}
          onOpen={() => actions.api.openInProvider(message)}
        />
      ) : null}
      <MessageMoreMenu />
    </div>
  );
}
