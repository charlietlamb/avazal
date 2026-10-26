import { browserTimeZone } from "@avazal/schema/zoned-time";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { MENU_HINT, MENU_ICON, MENU_NOTE } from "@avazal/ui/lib/popup";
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

export function PauseMenu({
  onPause,
  paused,
}: {
  readonly onPause: (until: Date | null) => void;
  readonly paused: Date | null;
}) {
  const { capabilities, now } = useChatDirectory();
  const zone = browserTimeZone();
  const provider = capabilities?.linkOut?.label ?? null;
  if (paused !== null) {
    return (
      <>
        <DropdownMenuItem onClick={() => onPause(null)}>
          <BellIcon className={MENU_ICON} />
          <span className="flex-1">Resume notifications</span>
          <span className={MENU_HINT}>
            Paused {untilLabel(paused, now, zone)}
          </span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
      </>
    );
  }
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <BellIcon className={MENU_ICON} />
        <span className="flex-1">Pause notifications</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-55">
        {provider === null ? null : (
          <p className={cn(MENU_NOTE, "pt-1.5 pb-1")}>
            Pause in {provider} too
          </p>
        )}
        {DND_DURATIONS.map((duration) => (
          <DropdownMenuItem
            key={duration}
            onClick={() => onPause(dndUntil(duration, now, zone))}
          >
            <span className="flex-1">{DND_LABEL[duration]}</span>
            {duration === "tomorrow" ? (
              <span className={MENU_HINT}>
                {chatClock(dndUntil(duration, now, zone), zone)}
              </span>
            ) : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
