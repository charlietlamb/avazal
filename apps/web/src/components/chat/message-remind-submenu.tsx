import type { ChatMessage } from "@avazal/schema/chat-message";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import {
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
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
  FLOATING_MENU,
  MENU_CARET,
  MENU_ICON,
  MENU_ITEM,
  MENU_SHORTCUT,
} from "@/components/mail/floating-menu";

const PRESETS = REMINDER_PRESETS.filter(({ preset }) => preset !== "3h");

const presetNote = (preset: ReminderPreset, at: Date, timeZone: string) => {
  switch (preset) {
    case "tomorrow":
      return chatClock(at, timeZone);
    case "nextWeek":
      return `${new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone }).format(at)} ${chatClock(at, timeZone)}`;
    default:
      return "";
  }
};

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
      <DropdownMenuSubTrigger
        caretClassName={MENU_CARET}
        className={cn(MENU_ITEM, "h-7")}
      >
        <span className={cn(MENU_ICON, "flex items-center justify-center")}>
          <ReminderIcon />
        </span>
        <span className="flex-1">Remind me</span>
        <span className={MENU_SHORTCUT}>Only in Avazal</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className={cn(FLOATING_MENU, "w-50")}>
        {PRESETS.map(({ label, preset }) => {
          const at = reminderAt(
            preset,
            now,
            timeZone,
            preferences.reminderTime
          );
          return (
            <DropdownMenuItem
              className={cn(MENU_ITEM, "h-7")}
              key={preset}
              onClick={() => {
                later.set(laterKeyOf(message), { remindAt: at });
                onDone();
              }}
            >
              <span className="flex-1">{label}</span>
              <span className={MENU_SHORTCUT}>
                {presetNote(preset, at, timeZone)}
              </span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
