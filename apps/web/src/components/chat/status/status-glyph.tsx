import type { MemberStatus } from "@avazal/schema/chat/chat";
import { shortcodeText } from "@avazal/schema/chat/messages/emoji-text";
import { CalendarBlankIcon } from "@phosphor-icons/react";

const CALENDAR_EMOJI: ReadonlySet<string> = new Set([
  ":calendar:",
  ":date:",
  ":spiral_calendar_pad:",
]);

export function StatusGlyph({ status }: { readonly status: MemberStatus }) {
  const emoji = status.emoji ?? "";
  if (emoji === "" || CALENDAR_EMOJI.has(emoji)) {
    return <CalendarBlankIcon className="size-3.75 text-icon" />;
  }
  return (
    <span className="flex size-3.75 shrink-0 items-center justify-center text-xs leading-none">
      {shortcodeText(emoji)}
    </span>
  );
}
