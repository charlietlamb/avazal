import type { Reaction } from "@avazal/schema/chat/messages/message";
import {
  Popover,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { TooltipTrigger } from "@avazal/ui/components/overlays/tooltip";
import { cn } from "@avazal/ui/lib/utils";
import { use } from "react";
import { reactedBy } from "@/chat/emoji/who-reacted";
import { AddReactionIcon } from "@/components/chat/chat-icons";
import { ChatEmojiTarget } from "@/components/chat/emoji/chat-emoji-target";
import { EmojiGlyph } from "@/components/chat/emoji/emoji-glyph";
import {
  EmojiPicker,
  pickerIntent,
} from "@/components/chat/emoji/emoji-picker";
import { EmojiPickerContent } from "@/components/chat/emoji/emoji-picker-content";
import { RollingCount } from "@/components/chat/feedback/rolling-count";
import { addReaction } from "@/components/chat/message/hover-bar/add-reaction";
import { MessageContext } from "@/components/chat/message/message-context";
import { reactionPill } from "@/components/chat/reactions/reaction-pill";
import { Reactors } from "@/components/chat/reactions/reactors";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function ReactionPills({
  reactions,
}: {
  readonly reactions: readonly Reaction[];
}) {
  const { me } = useChatDirectory();
  const context = use(MessageContext);
  const actions = context?.actions ?? null;
  const message = context?.state.message ?? null;
  const live = actions !== null && message !== null;
  const toggle = (reaction: Reaction) => {
    if (live) {
      actions.api.react(message, reaction.emoji, !reactedBy(reaction, me));
    }
  };
  const pick = (name: string) => {
    if (!live) {
      return;
    }
    addReaction(actions.api, message, name, me);
    actions.setOverlay("pills-picker", false);
  };
  return (
    <div className="flex flex-wrap items-center gap-1">
      {reactions.map((reaction) => (
        <ChatEmojiTarget
          key={reaction.emoji}
          name={reaction.emoji}
          tooltip={
            <span className="text-ink-muted">
              <Reactors me={me} reaction={reaction} />
            </span>
          }
          url={reaction.url}
        >
          <TooltipTrigger
            aria-pressed={reactedBy(reaction, me)}
            className={reactionPill({
              interactive: live,
              own: reactedBy(reaction, me),
            })}
            disabled={!live}
            onClick={() => toggle(reaction)}
            render={<button type="button" />}
          >
            <EmojiGlyph name={reaction.emoji} url={reaction.url} />
            <RollingCount count={reaction.count} />
          </TooltipTrigger>
        </ChatEmojiTarget>
      ))}
      {live ? (
        <Popover
          onOpenChange={(open) => actions.setOverlay("pills-picker", open)}
          open={context?.state.overlay === "pills-picker"}
        >
          <PopoverTrigger
            {...pickerIntent}
            aria-label="Add reaction"
            className={cn(
              reactionPill({ interactive: true, own: false }),
              "w-7 justify-center text-icon"
            )}
          >
            <AddReactionIcon />
          </PopoverTrigger>
          <EmojiPickerContent align="start">
            <EmojiPicker onPick={pick} />
          </EmojiPickerContent>
        </Popover>
      ) : null}
    </div>
  );
}
