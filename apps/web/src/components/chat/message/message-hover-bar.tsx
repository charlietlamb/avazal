import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/popover";
import {
  FLOATING_BAR,
  FLOATING_BAR_BUTTON,
  FLOATING_BAR_DIVIDER,
  FLOATING_BAR_LABEL_BUTTON,
} from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { recordEmoji, useFrequentEmoji } from "@/chat/frequent-emoji";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  CommentIcon,
  ForwardIcon,
  ReactIcon,
} from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import { EmojiGlyph } from "@/components/chat/emoji-glyph";
import { EmojiPicker, PICKER_SURFACE } from "@/components/chat/emoji-picker";
import { useMessage } from "@/components/chat/message/message-context";
import { MessageMoreMenu } from "@/components/chat/message-menu/message-more-menu";
import { ProviderSourceMark } from "@/components/chat/provider-source-mark";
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
      className={cn(FLOATING_BAR, "absolute -top-4 right-6 z-10")}
      data-hover-bar
    >
      {frequent.slice(0, QUICK).map((name) => (
        <button
          aria-label={`React with :${name}:`}
          className={cn(
            FLOATING_BAR_BUTTON,
            "text-sm leading-4 [&_img]:size-3.5"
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
        <PopoverTrigger
          aria-label="Add reaction"
          className={FLOATING_BAR_BUTTON}
        >
          <ReactIcon />
        </PopoverTrigger>
        <PopoverContent align="end" className={PICKER_SURFACE}>
          <EmojiPicker onPick={add} />
        </PopoverContent>
      </Popover>
      <span className={FLOATING_BAR_DIVIDER} />
      {canReplyHere ? (
        <ChatLink
          aria-label="Reply in thread"
          className={FLOATING_BAR_LABEL_BUTTON}
          to={{
            kind: "conversation",
            conversationId: message.conversationId,
            threadId: message.thread?.rootId ?? message.id,
          }}
        >
          <CommentIcon />
          Reply
        </ChatLink>
      ) : null}
      <button
        aria-label="Forward message"
        className={FLOATING_BAR_BUTTON}
        onClick={() => actions.setOverlay("forward", true)}
        type="button"
      >
        <ForwardIcon />
      </button>
      {message.deletedAt === null ? (
        <SaveLaterButton className={FLOATING_BAR_BUTTON} message={message} />
      ) : null}
      {message.deletedAt === null ? (
        <ProviderSourceMark
          className={FLOATING_BAR_BUTTON}
          label={(service) => `Open message in ${service}`}
          markClassName="size-3.5"
          onOpen={() => actions.api.openInProvider(message)}
        />
      ) : null}
      <MessageMoreMenu />
    </div>
  );
}
