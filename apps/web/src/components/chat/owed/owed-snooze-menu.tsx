import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_HINT, MENU_NOTE } from "@avazal/ui/lib/popup";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { REMINDER_PRESETS, reminderAt } from "@/chat/later/later-reminders";
import { dayClock } from "@/chat/saved/saved-time";
import { useChatPreferences } from "@/chat/view/use-chat-preferences";
import { BookmarkIcon } from "@/components/chat/chat-icons";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { browserTimeZone } from "@/lib/browser-time-zone";

export function OwedSnoozeMenu({
  onSnooze,
}: {
  readonly onSnooze: (until: Date) => void;
}) {
  const { now } = useChatDirectory();
  const { preferences } = useChatPreferences();
  const timeZone = browserTimeZone();
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        className={buttonVariants({ size: "compact-sm", variant: "ghost" })}
      >
        <BookmarkIcon />
        Snooze
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <p className={MENU_NOTE}>Move to Later until</p>
        {REMINDER_PRESETS.map(({ label, preset }) => {
          const at = reminderAt(
            preset,
            now,
            timeZone,
            preferences.reminderTime
          );
          return (
            <DropdownMenuItem key={preset} onClick={() => onSnooze(at)}>
              <span className="flex-1">{label}</span>
              <span className={MENU_HINT}>{dayClock(at, now, timeZone)}</span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
