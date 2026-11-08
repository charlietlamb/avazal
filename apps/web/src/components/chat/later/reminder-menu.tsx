import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { MENU_HINT, MENU_NOTE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import {
  REMINDER_PRESETS,
  reminderAt,
  reminderLabel,
} from "@/chat/later/later-reminders";
import { dayClock } from "@/chat/saved/saved-time";
import { ReminderIcon } from "@/components/chat/chat-icons";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { SendTimeDialog } from "@/components/mail/sending/send-time-dialog";
import { browserTimeZone } from "@/lib/browser-time-zone";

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
            `relative flex h-5.5 shrink-0 items-center gap-1.5 self-center rounded-item px-2 text-xs outline-none ${FOCUS_RING} data-popup-open:bg-chip`,
            set
              ? "bg-chip font-medium text-ink [&_svg]:text-ink-secondary"
              : "text-ink-faint hover:bg-alpha-4 hover:text-ink-muted"
          )}
        >
          {set ? <ReminderIcon /> : null}
          {reminderLabel(remindAt, now, timeZone)}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <p className={MENU_NOTE}>Remind me about this</p>
          {REMINDER_PRESETS.map(({ label, preset }) => {
            const at = reminderAt(preset, now, timeZone, reminderTime);
            return (
              <DropdownMenuItem key={preset} onClick={() => onRemind(at)}>
                <span className="flex-1">{label}</span>
                <span className={MENU_HINT}>{dayClock(at, now, timeZone)}</span>
              </DropdownMenuItem>
            );
          })}
          <DropdownMenuItem onClick={() => setPicking(true)}>
            Custom…
          </DropdownMenuItem>
          {set ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onRemind(null)}>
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
