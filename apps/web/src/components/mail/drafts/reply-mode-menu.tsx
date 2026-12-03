import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { ArrowBendUpLeftIcon, CaretDownIcon } from "@phosphor-icons/react";
import type { ReplyMode } from "@/mail/compose/recipients/reply-mode";

export const REPLY_CHIP =
  "flex h-6 shrink-0 items-center gap-1.5 rounded-item bg-alpha-4 pr-1 pl-1.5 font-medium text-ink text-xs leading-4";

const LABELS: Readonly<Record<ReplyMode, string>> = {
  reply: "Reply",
  all: "Reply all",
};

export function ReplyModeMenu({
  canChoose,
  mode,
  name,
  onChoose,
  onEditRecipients,
  onForward,
}: {
  readonly canChoose: boolean;
  readonly mode: ReplyMode;
  readonly name: string;
  readonly onChoose: (mode: ReplyMode) => void;
  readonly onEditRecipients: () => void;
  readonly onForward: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            aria-label="Reply options"
            className={cn(
              REPLY_CHIP,
              `outline-none hover:bg-alpha-8 ${FOCUS_RING} aria-expanded:bg-alpha-8`
            )}
            type="button"
          />
        }
      >
        <ArrowBendUpLeftIcon className="size-3.5 text-ink-muted" />
        {LABELS[mode]}
        <CaretDownIcon className="size-2.5 text-icon" weight="bold" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-58" side="top">
        {canChoose ? (
          <>
            <DropdownMenuCheckboxItem
              checked={mode === "reply"}
              onCheckedChange={() => onChoose("reply")}
            >
              <span className="flex-1">{LABELS.reply}</span>
              <span className="text-ink-faint text-xs leading-4">
                {name} only
              </span>
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={mode === "all"}
              onCheckedChange={() => onChoose("all")}
            >
              {LABELS.all}
            </DropdownMenuCheckboxItem>
          </>
        ) : null}
        <DropdownMenuItem onClick={onForward}>Forward</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onEditRecipients}>Add Cc</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
