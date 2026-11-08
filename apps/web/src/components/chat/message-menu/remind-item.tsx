import {
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { clock12, weekdayClock } from "@avazal/ui/lib/time/time-label";
import {
  REMINDER_PRESETS,
  type ReminderPreset,
  reminderAt,
} from "@/chat/later/later-reminders";
import { useLater } from "@/chat/later/use-later";
import { messageKeyOf } from "@/chat/messages/message-key";
import { useChatPreferences } from "@/chat/view/use-chat-preferences";
import { ReminderIcon } from "@/components/chat/chat-icons";
import { useMessage } from "@/components/chat/message/message-context";
import {
  MESSAGE_MENU_ICON,
  MESSAGE_MENU_NOTE,
  MESSAGE_MENU_ROW,
} from "@/components/chat/message-menu/message-menu-styles";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { browserTimeZone } from "@/lib/browser-time-zone";

const presetNote = (preset: ReminderPreset, at: Date, timeZone: string) =>
  preset === "nextWeek" ? weekdayClock(at, timeZone) : clock12(at, timeZone);

export function RemindItem() {
  const { actions, state } = useMessage();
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
                later.set(messageKeyOf(state.message), { remindAt: at });
                actions?.setOverlay("menu", false);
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
