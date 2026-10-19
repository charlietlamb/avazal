import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { Kbd } from "@avazal/ui/components/ui/kbd";
import { CalendarBlankIcon } from "@phosphor-icons/react";
import type { ReactElement } from "react";
import { SendTimeDialog } from "@/components/mail/send-time-dialog";
import { presetTime } from "@/mail/schedule-label";
import { useSendLater } from "@/mail/use-send-later";

export function SendLaterMenu({
  disabled = false,
  heading,
  onPick,
  trigger,
}: {
  readonly disabled?: boolean;
  readonly heading: string;
  readonly onPick: (at: Date) => void;
  readonly trigger: ReactElement;
}) {
  const later = useSendLater(onPick);
  const now = new Date();
  return (
    <>
      <DropdownMenu onOpenChange={later.setMenuOpen} open={later.menuOpen}>
        <DropdownMenuTrigger disabled={disabled} render={trigger} />
        <DropdownMenuContent align="end" className="w-64" side="top">
          <DropdownMenuGroup>
            <p className="px-2 pt-1 pb-1.5 text-ink-faint text-xs leading-4">
              {heading}
            </p>
            {later.presets.map((preset) => (
              <DropdownMenuItem
                key={preset.id}
                onClick={() => later.pick(preset.at)}
              >
                <span className="flex-1">{preset.label}</span>
                <span className="text-ink-muted text-xs tabular-nums">
                  {presetTime(preset.at, now, later.timeZone)}
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={later.pickTime} ref={later.pickItem}>
            <CalendarBlankIcon className="size-4 text-icon" />
            <span className="flex-1">Pick a time…</span>
            <Kbd variant="muted">T</Kbd>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <SendTimeDialog
        onClose={later.close}
        onPick={later.pick}
        open={later.picking}
        timeZone={later.timeZone}
      />
    </>
  );
}
