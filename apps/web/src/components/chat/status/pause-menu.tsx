import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { chatClock } from "@/chat/chat-time";
import { useChatDirectory } from "@/components/chat/chat-context";
import { BellIcon } from "@/components/chat/profile/profile-icons";
import {
  DND_DURATIONS,
  DND_LABEL,
  dndUntil,
} from "@/components/chat/status/dnd-durations";
import { untilLabel } from "@/components/chat/status/status-time";
import { localTimeZone } from "@/components/chat/status/zoned-time";
import {
  FLOATING_MENU,
  MENU_CARET,
  MENU_ICON,
  MENU_ITEM,
  MENU_NOTE,
  MENU_SEPARATOR,
  MENU_SHORTCUT,
} from "@/components/mail/floating-menu";

const ROW = cn(MENU_ITEM, "h-7");

export function PauseMenu({
  onPause,
  paused,
}: {
  readonly onPause: (until: Date | null) => void;
  readonly paused: Date | null;
}) {
  const { capabilities, now } = useChatDirectory();
  const zone = localTimeZone();
  const provider = capabilities?.linkOut?.label ?? null;
  if (paused !== null) {
    return (
      <>
        <DropdownMenuItem className={ROW} onClick={() => onPause(null)}>
          <BellIcon className={MENU_ICON} />
          <span className="flex-1">Resume notifications</span>
          <span className={MENU_SHORTCUT}>
            Paused {untilLabel(paused, now, zone)}
          </span>
        </DropdownMenuItem>
        <DropdownMenuSeparator className={cn(MENU_SEPARATOR, "my-1")} />
      </>
    );
  }
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger caretClassName={MENU_CARET} className={ROW}>
        <BellIcon className={MENU_ICON} />
        <span className="flex-1">Pause notifications</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className={cn("w-55", FLOATING_MENU)}>
        {provider === null ? null : (
          <p className={cn(MENU_NOTE, "pt-1.5 pb-1")}>
            Pause in {provider} too
          </p>
        )}
        {DND_DURATIONS.map((duration) => (
          <DropdownMenuItem
            className={ROW}
            key={duration}
            onClick={() => onPause(dndUntil(duration, now, zone))}
          >
            <span className="flex-1">{DND_LABEL[duration]}</span>
            {duration === "tomorrow" ? (
              <span className={MENU_SHORTCUT}>
                {chatClock(dndUntil(duration, now, zone), zone)}
              </span>
            ) : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
