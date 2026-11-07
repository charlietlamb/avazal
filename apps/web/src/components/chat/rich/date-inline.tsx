import { Pill } from "@avazal/ui/components/pill/pill";
import { CalendarBlankIcon } from "@phosphor-icons/react";
import { slackDate } from "@/chat/slack-date";
import { useChatDirectory } from "@/components/chat/chat-context";
import type { InlineProps } from "@/components/chat/rich/inline-props";

export function DateInline({ inline }: InlineProps<"Date">) {
  const { now } = useChatDirectory();
  return (
    <Pill render={<time dateTime={inline.at.toISOString()} />} variant="inline">
      <Pill.Icon render={<CalendarBlankIcon weight="bold" />} />
      <Pill.Label>
        {slackDate(inline.format, inline.at, now, inline.fallback)}
      </Pill.Label>
    </Pill>
  );
}
