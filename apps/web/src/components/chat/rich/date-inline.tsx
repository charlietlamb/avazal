import { CalendarBlankIcon } from "@phosphor-icons/react";
import { slackDate } from "@/chat/slack-date";
import { useChatDirectory } from "@/components/chat/chat-context";
import { PILL_ICON, PillLabel } from "@/components/chat/inline-pill";
import type { InlineProps } from "@/components/chat/rich/inline-props";
import { PILL } from "@/components/chat/rich/pill-styles";

export function DateInline({ inline }: InlineProps<"Date">) {
  const { now } = useChatDirectory();
  return (
    <time className={PILL} dateTime={inline.at.toISOString()}>
      <CalendarBlankIcon className={PILL_ICON} weight="bold" />
      <PillLabel>
        {slackDate(inline.format, inline.at, now, inline.fallback)}
      </PillLabel>
    </time>
  );
}
