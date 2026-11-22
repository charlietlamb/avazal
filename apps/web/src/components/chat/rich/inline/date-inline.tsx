import { InlineRef } from "@avazal/ui/components/inline-ref/inline-ref";
import { CalendarBlankIcon } from "@phosphor-icons/react";
import { slackDate } from "@/chat/slack-date";
import type { InlineProps } from "@/components/chat/rich/inline/inline-props";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function DateInline({ inline }: InlineProps<"Date">) {
  const { now } = useChatDirectory();
  return (
    <InlineRef render={<time dateTime={inline.at.toISOString()} />}>
      <InlineRef.Icon>
        <CalendarBlankIcon weight="bold" />
      </InlineRef.Icon>
      <InlineRef.Label>
        {slackDate(inline.format, inline.at, now, inline.fallback)}
      </InlineRef.Label>
    </InlineRef>
  );
}
