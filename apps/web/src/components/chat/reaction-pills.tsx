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
import { Fragment } from "react";
import { recordEmoji } from "@/chat/frequent-emoji";
import { targetKey } from "@/chat/message-ui-store";
import { reactorParts } from "@/chat/who-reacted";
import { useChatDirectory } from "@/components/chat/chat-context";
import { AddReactionIcon } from "@/components/chat/chat-icons";
import { EmojiGlyph } from "@/components/chat/emoji-glyph";
import { EmojiPicker, PICKER_SURFACE } from "@/components/chat/emoji-picker";
import { MemberLink, MemberName } from "@/components/chat/member-link";
import {
  setOverlay,
  useCurrentMessage,
  useMessageActions,
  useOverlay,
} from "@/components/chat/message-actions-context";

const PILL =
  "flex h-6 items-center gap-1 rounded-full px-2 font-semibold text-xs ring-1 ring-inset transition-colors outline-none focus-visible:ring-ring";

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
      <MemberLink
        className="font-medium"
        key={`part:${index}`}
        memberId={part.memberId}
      >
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
  const target = useCurrentMessage();
  const value = useMessageActions();
  const overlay = useOverlay(
    value?.store,
    target === null ? "" : targetKey(target)
  );
  const live = target !== null && value !== null;
  const toggle = (reaction: Reaction) => {
    if (live) {
      value.actions.react(
        target.message,
        reaction.emoji,
        !isMine(reaction, me)
      );
    }
  };
  const pick = (name: string) => {
    if (!live) {
      return;
    }
    recordEmoji(name);
    const existing = reactions.find((reaction) => reaction.emoji === name);
    value.actions.react(
      target.message,
      name,
      existing === undefined || !isMine(existing, me)
    );
    setOverlay(value.store, target, "pills-picker", false);
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
      {reactions.map((reaction) => (
        <Tooltip key={reaction.emoji}>
          <TooltipTrigger
            aria-pressed={isMine(reaction, me)}
            className={cn(
              PILL,
              isMine(reaction, me)
                ? "bg-brand/15 text-brand-text ring-brand/40"
                : "bg-alpha-4 text-ink-muted ring-border",
              live && "hover:bg-alpha-8"
            )}
            disabled={!live}
            onClick={() => toggle(reaction)}
            render={<button type="button" />}
          >
            <EmojiGlyph name={reaction.emoji} />
            <span className="tabular-nums">{reaction.count}</span>
          </TooltipTrigger>
          <TooltipContent className="w-60 flex-col items-start gap-1 px-2 py-1.5 font-normal">
            <span className="text-subject leading-7 [&_img]:size-6">
              <EmojiGlyph name={reaction.emoji} />
            </span>
            <span>
              <Reactors me={me} reaction={reaction} />
            </span>
          </TooltipContent>
        </Tooltip>
      ))}
      {live ? (
        <Popover
          onOpenChange={(open) =>
            setOverlay(value.store, target, "pills-picker", open)
          }
          open={overlay === "pills-picker"}
        >
          <PopoverTrigger
            aria-label="Add reaction"
            className={cn(
              PILL,
              "w-8 justify-center bg-alpha-4 text-icon ring-border hover:bg-alpha-8"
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
