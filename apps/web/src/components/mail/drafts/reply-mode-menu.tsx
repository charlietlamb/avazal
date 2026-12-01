import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { ArrowBendUpLeftIcon, CaretDownIcon } from "@phosphor-icons/react";
import type { ReplyMode } from "@/mail/compose/recipients/reply-mode";

const LABELS: Readonly<Record<ReplyMode, string>> = {
  reply: "Reply",
  all: "Reply all",
};

export function ReplyModeMenu({
  canChoose,
  mode,
  onChoose,
  onEditRecipients,
}: {
  readonly canChoose: boolean;
  readonly mode: ReplyMode;
  readonly onChoose: (mode: ReplyMode) => void;
  readonly onEditRecipients: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            aria-label="Reply options"
            className="flex h-6 shrink-0 items-center gap-1.5 rounded-item bg-alpha-4 pr-1 pl-1.5 font-medium text-ink text-xs leading-4 outline-none hover:bg-alpha-8 focus-visible:ring-2 focus-visible:ring-ring/40 aria-expanded:bg-alpha-8"
            type="button"
          />
        }
      >
        <ArrowBendUpLeftIcon className="size-3.5 text-ink-muted" />
        {LABELS[mode]}
        <CaretDownIcon className="size-2.5 text-icon" weight="bold" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-44" side="top">
        {canChoose
          ? (["reply", "all"] as const).map((choice) => (
              <DropdownMenuCheckboxItem
                checked={choice === mode}
                key={choice}
                onCheckedChange={() => onChoose(choice)}
              >
                {LABELS[choice]}
              </DropdownMenuCheckboxItem>
            ))
          : null}
        {canChoose ? <DropdownMenuSeparator /> : null}
        <DropdownMenuItem onClick={onEditRecipients}>
          Edit recipients
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
