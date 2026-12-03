import { Kbd } from "@avazal/ui/components/kbd";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_NOTE } from "@avazal/ui/lib/popup";
import { CalendarBlankIcon } from "@phosphor-icons/react";
import type { ReactElement } from "react";
import { SendTimeDialog } from "@/components/mail/sending/send-time-dialog";
import { presetTime } from "@/mail/sending/schedule/schedule-label";
import {
  type MenuControl,
  useSendLater,
} from "@/mail/sending/schedule/use-send-later";

export function SendLaterMenu({
  control = null,
  disabled = false,
  heading,
  initialPicking = false,
  onPick,
  trigger,
}: {
  readonly control?: MenuControl | null;
  readonly disabled?: boolean;
  readonly heading: string;
  readonly initialPicking?: boolean;
  readonly onPick: (at: Date) => void;
  readonly trigger: ReactElement;
}) {
  const {
    close,
    menuOpen,
    pick,
    pickItem,
    picking,
    pickTime,
    presets,
    setMenuOpen,
    timeZone,
  } = useSendLater(onPick, control, initialPicking);
  const now = new Date();
  return (
    <>
      <DropdownMenu onOpenChange={setMenuOpen} open={menuOpen}>
        <DropdownMenuTrigger disabled={disabled} render={trigger} />
        <DropdownMenuContent align="end" className="w-64" side="top">
          <DropdownMenuGroup>
            <p className={MENU_NOTE}>{heading}</p>
            {presets.map((preset) => (
              <DropdownMenuItem key={preset.id} onClick={() => pick(preset.at)}>
                <span className="flex-1">{preset.label}</span>
                <span className="text-ink-muted text-xs tabular-nums">
                  {presetTime(preset.at, now, timeZone)}
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={pickTime} ref={pickItem}>
            <CalendarBlankIcon className="size-4 text-icon" />
            <span className="flex-1">Pick a time…</span>
            <Kbd>T</Kbd>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <SendTimeDialog
        onClose={close}
        onPick={pick}
        open={picking}
        timeZone={timeZone}
      />
    </>
  );
}
