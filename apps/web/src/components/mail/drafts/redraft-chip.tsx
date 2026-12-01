import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react";

export function RedraftChip({
  note,
  onKeep,
  onRedraft,
}: {
  readonly note: string;
  readonly onKeep: () => void;
  readonly onRedraft: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            className="flex h-5 shrink-0 items-center gap-1.25 rounded-item px-1.5 font-medium text-ink-faint text-xs leading-4 shadow-[inset_0_0_0_0.5px_var(--tab-edge)] outline-none hover:text-ink-secondary focus-visible:ring-2 focus-visible:ring-ring/40 aria-expanded:text-ink-secondary"
            title={note}
            type="button"
          />
        }
      >
        <ArrowCounterClockwiseIcon
          aria-hidden
          className="size-2.5"
          weight="bold"
        />
        Redraft
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44" side="top">
        <DropdownMenuItem onClick={onRedraft}>Redraft</DropdownMenuItem>
        <DropdownMenuItem onClick={onKeep}>Keep this draft</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
