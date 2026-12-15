import {
  Popover,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { MESSAGE_BAR, MESSAGE_BAR_BUTTON } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import {
  AddReactionIcon,
  ForwardIcon,
  ReplyThreadIcon,
} from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import {
  EmojiPicker,
  pickerIntent,
} from "@/components/chat/emoji/emoji-picker";
import { EmojiPickerContent } from "@/components/chat/emoji/emoji-picker-content";
import { SaveLaterButton } from "@/components/chat/later/save-later-button";
import { addReaction } from "@/components/chat/message/hover-bar/add-reaction";
import { MessageBarTooltip } from "@/components/chat/message/hover-bar/message-bar-tooltip";
import { useHoverBarFit } from "@/components/chat/message/hover-bar/use-hover-bar-fit";
import { useMutedTooltip } from "@/components/chat/message/hover-bar/use-muted-tooltip";
import { useMessage } from "@/components/chat/message/message-context";
import { MessageMenu } from "@/components/chat/message/message-menu";
import { MessageMoreMenu } from "@/components/chat/message-menu/message-more-menu";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { ProviderSourceMark } from "@/components/chat/sources/provider-source-mark";

export function MessageHoverBar() {
  const { actions, meta, state } = useMessage();
  const { me } = useChatDirectory();
  const { measure, narrow } = useHoverBarFit();
  const reactTooltip = useMutedTooltip(state.overlay === "picker");
  if (state.bar === "hidden" || actions === null) {
    return null;
  }
  const { message, target } = state;
  const add = (name: string) => {
    addReaction(actions.api, message, name, me);
    actions.closeOverlay();
  };
  const present = message.deletedAt === null;
  const writable = meta.conversation?.archived !== true;
  const canReply = target.place === "stream" && present && writable;
  return (
    <div
      className={cn(MESSAGE_BAR, "absolute -top-3.5 right-4 z-10")}
      data-hover-bar
      ref={measure}
      {...pickerIntent}
    >
      {writable ? (
        <Popover
          onOpenChange={(open) => actions.setOverlay("picker", open)}
          open={state.overlay === "picker"}
        >
          <MessageBarTooltip
            disabled={reactTooltip.muted}
            label="Add reaction"
            shortcut="R"
          >
            <PopoverTrigger
              aria-label="Add reaction"
              className={MESSAGE_BAR_BUTTON}
              {...reactTooltip.triggerProps}
            >
              <AddReactionIcon />
            </PopoverTrigger>
          </MessageBarTooltip>
          <EmojiPickerContent align="end">
            <EmojiPicker onPick={add} />
          </EmojiPickerContent>
        </Popover>
      ) : null}
      {canReply ? (
        <MessageBarTooltip label="Reply to thread" shortcut="T">
          <ChatLink
            aria-label="Reply to thread"
            className={MESSAGE_BAR_BUTTON}
            to={{
              kind: "conversation",
              conversationId: message.conversationId,
              threadId: message.thread?.rootId ?? message.id,
            }}
          >
            <ReplyThreadIcon />
          </ChatLink>
        </MessageBarTooltip>
      ) : null}
      {narrow ? null : (
        <MessageBarTooltip label="Forward message" shortcut="F">
          <button
            aria-label="Forward message"
            className={MESSAGE_BAR_BUTTON}
            onClick={() => actions.setOverlay("forward", true)}
            type="button"
          >
            <ForwardIcon />
          </button>
        </MessageBarTooltip>
      )}
      {present && !narrow ? (
        <SaveLaterButton className={MESSAGE_BAR_BUTTON} message={message} />
      ) : null}
      {present && !narrow ? (
        <ProviderSourceMark
          className={cn(MESSAGE_BAR_BUTTON, "[&>svg]:size-3.5")}
          label={(service) => `Open in ${service}`}
          markClassName="size-3.5"
          onOpen={() => actions.api.openInProvider(message)}
          side="top"
        />
      ) : null}
      <MessageMoreMenu>
        {narrow ? <MessageMenu.Forward /> : null}
        {narrow && present ? <MessageMenu.Save /> : null}
      </MessageMoreMenu>
    </div>
  );
}
