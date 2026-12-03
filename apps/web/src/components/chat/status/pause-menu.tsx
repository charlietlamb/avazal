import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_HINT } from "@avazal/ui/lib/popup";
import {
  DND_DURATIONS,
  DND_LABEL,
  dndEndLabel,
  dndUntil,
} from "@/chat/view/dnd-durations";
import {
  useChatDirectory,
} from "@/components/chat/shell/chat-context";
import { PausedTrigger } from "@/components/chat/status/paused-trigger";
import { AccountBellIcon } from "@/components/shell/account/account-menu-icons";
import { browserTimeZone } from "@/lib/browser-time-zone";

const ROWS_ABOVE_TRIGGER = -29;

export function PauseMenu({
  onCustom,
  onPause,
  paused,
}: {
  readonly onCustom: () => void;
  readonly onPause: (until: Date | null) => void;
  readonly paused: Date | null;
}) {
  const { now } = useChatDirectory();
  const zone = browserTimeZone();
  return (
    <DropdownMenuSub>
      {paused === null ? (
        <DropdownMenuSubTrigger>
          <AccountBellIcon />
          <span className="flex-1">Pause notifications</span>
        </DropdownMenuSubTrigger>
      ) : (
        <PausedTrigger until={dndEndLabel(paused, now, zone)} />
      )}
      <DropdownMenuSubContent alignOffset={ROWS_ABOVE_TRIGGER} className="w-60">
        {DND_DURATIONS.map((duration) => {
          const until = dndUntil(duration, now, zone);
          return (
            <DropdownMenuItem key={duration} onClick={() => onPause(until)}>
              <span className="flex-1">{DND_LABEL[duration]}</span>
              <span className={MENU_HINT}>{dndEndLabel(until, now, zone)}</span>
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        {paused === null ? null : (
          <DropdownMenuItem onClick={() => onPause(null)}>
            Resume notifications
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={onCustom}>Custom…</DropdownMenuItem>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
