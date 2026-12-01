import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { MENU_HINT } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { AtIcon, HashIcon } from "@phosphor-icons/react";
import { ComposerPlusIcon } from "@/components/chat/composer/frame/composer-icons";
import type { PromptInputEngine } from "@/prompt/use-prompt-input";

const ICON = "size-3.5 shrink-0 text-icon";

export function ComposePlus({
  prompt,
}: {
  readonly prompt: PromptInputEngine;
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label="Reference something"
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-full bg-chip text-ink-muted outline-none transition-colors hover:bg-alpha-8 hover:text-ink-secondary aria-expanded:bg-alpha-8 aria-expanded:text-ink-secondary",
          FOCUS_RING
        )}
      >
        <ComposerPlusIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuItem onClick={() => prompt.actions.reference("#")}>
          <HashIcon className={ICON} />
          Channel or list
          <span className={MENU_HINT}>#</span>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => prompt.actions.reference("@")}>
          <AtIcon className={ICON} />
          Person or agent
          <span className={MENU_HINT}>@</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
