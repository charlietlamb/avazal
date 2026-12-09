import {
  ContextMenu,
  ContextMenuTrigger,
} from "@avazal/ui/components/overlays/context-menu";
import {
  DropdownMenuContent,
  DropdownMenuItem,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { Tooltip } from "@avazal/ui/components/overlays/tooltip";
import type { ReactNode } from "react";
import { EmojiTooltipContent } from "@/components/chat/emoji/emoji-tooltip-content";
import { useChatEmojiImport } from "@/components/chat/emoji/use-chat-emoji-import";

export function ChatEmojiTarget({
  children,
  name,
  skinTone,
  tooltip,
  url,
}: {
  readonly children: ReactNode;
  readonly name: string;
  readonly skinTone?: number;
  readonly tooltip?: ReactNode;
  readonly url?: string;
}) {
  const action = useChatEmojiImport(name, url);
  const trigger = (
    <Tooltip>
      {children}
      <EmojiTooltipContent name={name} skinTone={skinTone} url={url}>
        {tooltip}
        {action === null ? null : (
          <span>Right-click to add to your organisation</span>
        )}
      </EmojiTooltipContent>
    </Tooltip>
  );
  if (url === undefined) {
    return trigger;
  }
  return (
    <ContextMenu disabled={action === null}>
      <ContextMenuTrigger render={<span className="contents" />}>
        {trigger}
      </ContextMenuTrigger>
      {action === null ? null : (
        <DropdownMenuContent>
          <DropdownMenuItem disabled={action.pending} onClick={action.add}>
            Add to your organisation
          </DropdownMenuItem>
        </DropdownMenuContent>
      )}
    </ContextMenu>
  );
}
