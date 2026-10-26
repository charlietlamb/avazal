import { browserTimeZone } from "@avazal/schema/zoned-time";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { MENU_FOOTNOTE, MENU_HINT, MENU_NOTE } from "@avazal/ui/lib/popup";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  DND_DURATIONS,
  DND_LABEL,
  dndEndLabel,
  dndUntil,
} from "@/components/chat/status/dnd-durations";
import { PausedTrigger } from "@/components/chat/status/paused-trigger";
import { AccountBellIcon } from "@/components/shell/account-menu-icons";

const GAP_PAST_MENU = 10;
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
  const { capabilities, now } = useChatDirectory();
  const zone = browserTimeZone();
  const provider = capabilities?.linkOut?.label ?? null;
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
      <DropdownMenuSubContent
        alignOffset={ROWS_ABOVE_TRIGGER}
        className="w-60"
        sideOffset={GAP_PAST_MENU}
      >
        <p className={MENU_NOTE}>Pause notifications</p>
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
        {provider === null ? null : (
          <p className={MENU_FOOTNOTE}>
            Pauses Avazal and {provider} together.
          </p>
        )}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
