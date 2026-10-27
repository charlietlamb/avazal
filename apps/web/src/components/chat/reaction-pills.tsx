import type { ExternalId } from "@avazal/schema/chat-ids";
import type { Reaction } from "@avazal/schema/chat-message";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/tooltip";
import { cn } from "@avazal/ui/lib/utils";
import { Fragment, use } from "react";
import { recordEmoji } from "@/chat/frequent-emoji";
import { reactorParts } from "@/chat/who-reacted";
import { useChatDirectory } from "@/components/chat/chat-context";
import { AddReactionIcon } from "@/components/chat/chat-icons";
import { EmojiGlyph } from "@/components/chat/emoji-glyph";
import { EmojiPicker, PICKER_SURFACE } from "@/components/chat/emoji-picker";
import { MemberLink, MemberName } from "@/components/chat/member-link";
import { MessageContext } from "@/components/chat/message/message-context";
import { reactionPill } from "@/components/chat/reaction-pill";

const isMine = (reaction: Reaction, me: ExternalId | null) =>
  me !== null && reaction.memberIds.includes(me);

function Reactors({
  me,
  reaction,
}: {
  readonly me: ExternalId | null;
  readonly reaction: Reaction;
}) {
  return reactorParts(reaction, me).map((part, index) =>
    part.kind === "text" ? (
      <Fragment key={`part:${index}`}>{part.text}</Fragment>
    ) : (
      <MemberLink key={`part:${index}`} memberId={part.memberId}>
        <MemberName memberId={part.memberId} />
      </MemberLink>
    )
  );
}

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
      actions.api.react(message, reaction.emoji, !isMine(reaction, me));
    }
  };
  const pick = (name: string) => {
    if (!live) {
      return;
    }
    recordEmoji(name);
    const existing = reactions.find((reaction) => reaction.emoji === name);
    actions.api.react(
      message,
      name,
      existing === undefined || !isMine(existing, me)
    );
    actions.setOverlay("pills-picker", false);
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
      {reactions.map((reaction) => (
        <Tooltip key={reaction.emoji}>
          <TooltipTrigger
            aria-pressed={isMine(reaction, me)}
            className={reactionPill({
              interactive: live,
              own: isMine(reaction, me),
            })}
            disabled={!live}
            onClick={() => toggle(reaction)}
            render={<button type="button" />}
          >
            <EmojiGlyph name={reaction.emoji} />
            <span className="tabular-nums">{reaction.count}</span>
          </TooltipTrigger>
          <TooltipContent className="max-w-60 flex-col items-start gap-0.5 px-2.5 py-1.5">
            <span>:{reaction.emoji}:</span>
            <span className="font-semibold text-ink-muted">
              <Reactors me={me} reaction={reaction} />
            </span>
          </TooltipContent>
        </Tooltip>
      ))}
      {live ? (
        <Popover
          onOpenChange={(open) => actions.setOverlay("pills-picker", open)}
          open={context?.state.overlay === "pills-picker"}
        >
          <PopoverTrigger
            aria-label="Add reaction"
            className={cn(
              reactionPill({ interactive: true, own: false }),
              "w-8 justify-center text-icon"
            )}
          >
            <AddReactionIcon />
          </PopoverTrigger>
          <PopoverContent align="start" className={PICKER_SURFACE}>
            <EmojiPicker onPick={pick} />
          </PopoverContent>
        </Popover>
      ) : null}
    </div>
  );
}
