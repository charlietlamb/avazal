import { browserTimeZone } from "@avazal/schema/zoned-time";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import {
  REMINDER_PRESETS,
  reminderAt,
  reminderLabel,
} from "@/chat/later-reminders";
import { dayClock } from "@/chat/saved-time";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ReminderIcon } from "@/components/chat/chat-icons";
import {
  FLOATING_MENU,
  MENU_ITEM,
  MENU_NOTE,
  MENU_SEPARATOR,
  MENU_SHORTCUT,
} from "@/components/mail/floating-menu";
import { SendTimeDialog } from "@/components/mail/send-time-dialog";

export function ReminderMenu({
  defaultOpen = false,
  onRemind,
  remindAt,
  reminderTime,
}: {
  readonly defaultOpen?: boolean;
  readonly onRemind: (at: Date | null) => void;
  readonly remindAt: Date | null;
  readonly reminderTime: string;
}) {
  const { now } = useChatDirectory();
  const [picking, setPicking] = useState(false);
  const timeZone = browserTimeZone();
  const set = remindAt !== null;
  return (
    <>
      <DropdownMenu defaultOpen={defaultOpen} modal={false}>
        <DropdownMenuTrigger
          className={cn(
            "relative flex h-5.5 shrink-0 items-center gap-1.5 self-center rounded-item px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/30 data-popup-open:bg-chip",
            set
              ? "bg-chip font-medium text-ink [&_svg]:text-ink-secondary"
              : "text-ink-faint hover:bg-alpha-4 hover:text-ink-muted"
          )}
        >
          {set ? <ReminderIcon /> : null}
          {reminderLabel(remindAt, now, timeZone)}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className={cn(FLOATING_MENU, "w-60")}>
          <p className={MENU_NOTE}>Remind me about this</p>
          {REMINDER_PRESETS.map(({ label, preset }) => {
            const at = reminderAt(preset, now, timeZone, reminderTime);
            return (
              <DropdownMenuItem
                className={MENU_ITEM}
                key={preset}
                onClick={() => onRemind(at)}
              >
                <span className="flex-1">{label}</span>
                <span className={MENU_SHORTCUT}>
                  {dayClock(at, now, timeZone)}
                </span>
              </DropdownMenuItem>
            );
          })}
          <DropdownMenuItem
            className={MENU_ITEM}
            onClick={() => setPicking(true)}
          >
            Custom…
          </DropdownMenuItem>
          {set ? (
            <>
              <DropdownMenuSeparator className={cn(MENU_SEPARATOR, "my-1")} />
              <DropdownMenuItem
                className={MENU_ITEM}
                onClick={() => onRemind(null)}
              >
                Remove reminder
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <SendTimeDialog
        onClose={() => setPicking(false)}
        onPick={(at) => {
          setPicking(false);
          onRemind(at);
        }}
        open={picking}
        timeZone={timeZone}
      />
    </>
  );
}
