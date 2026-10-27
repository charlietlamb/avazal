import type { ChatMessage } from "@avazal/schema/chat-message";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import {
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { formatIn } from "@avazal/ui/lib/format-date";
import { MENU_HINT } from "@avazal/ui/lib/popup";
import { chatClock } from "@/chat/chat-time";
import { laterKeyOf } from "@/chat/later-cache";
import {
  REMINDER_PRESETS,
  type ReminderPreset,
  reminderAt,
} from "@/chat/later-reminders";
import { useChatPreferences } from "@/chat/use-chat-preferences";
import { useLater } from "@/chat/use-later";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ReminderIcon } from "@/components/chat/chat-icons";
import {
  MESSAGE_MENU_ICON,
  MESSAGE_MENU_NOTE,
  MESSAGE_MENU_ROW,
} from "@/components/chat/message-menu-row";

const presetNote = (preset: ReminderPreset, at: Date, timeZone: string) =>
  preset === "nextWeek"
    ? `${formatIn(at, "EEE", timeZone)} ${chatClock(at, timeZone)}`
    : chatClock(at, timeZone);

export function MessageRemindSubmenu({
  message,
  onDone,
}: {
  readonly message: ChatMessage;
  readonly onDone: () => void;
}) {
  const { now, workspaceId } = useChatDirectory();
  const later = useLater(workspaceId);
  const { preferences } = useChatPreferences();
  const timeZone = browserTimeZone();
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger className={MESSAGE_MENU_ROW}>
        <span className={MESSAGE_MENU_ICON}>
          <ReminderIcon />
        </span>
        <span className="flex-1">Remind me</span>
        <span className={MENU_HINT}>Only in Avazal</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-55 p-1">
        {REMINDER_PRESETS.map(({ label, preset }) => {
          const at = reminderAt(
            preset,
            now,
            timeZone,
            preferences.reminderTime
          );
          return (
            <DropdownMenuItem
              className={MESSAGE_MENU_ROW}
              key={preset}
              onClick={() => {
                later.set(laterKeyOf(message), { remindAt: at });
                onDone();
              }}
            >
              <span className="flex-1">{label}</span>
              <span className={MESSAGE_MENU_NOTE}>
                {presetNote(preset, at, timeZone)}
              </span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
