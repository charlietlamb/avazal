import { browserTimeZone, type LocalDate } from "@avazal/schema/zoned-time";
import { localToday } from "@/calendar/calendar-layout";
import { ThreadDayPane } from "@/calendar/thread-day-pane";
import { useChatDirectory } from "@/components/chat/chat-context";

export function LinkedEventDay({ date }: { readonly date: LocalDate }) {
  const { now } = useChatDirectory();
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ThreadDayPane
        initialDay={date}
        times={null}
        today={localToday(now, browserTimeZone())}
      />
    </div>
  );
}
