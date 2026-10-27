import type { ScheduledMessage } from "@avazal/schema/chat-api";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ClockIcon } from "@/components/chat/composer/composer-icons";
import {
  COMPOSER_STRIP,
  COMPOSER_STRIP_ACTION,
} from "@/components/chat/composer/composer-styles";
import { useConversationComposer } from "@/components/chat/composer/conversation-composer-context";
import { scheduledFor } from "@/mail/schedule-label";

const scheduledSummary = (
  scheduled: readonly ScheduledMessage[],
  now: Date,
  timeZone: string
) => {
  const next = scheduled[0];
  if (next === undefined) {
    return "";
  }
  const when = scheduledFor(next.sendAt, now, timeZone);
  return scheduled.length === 1
    ? `1 message scheduled for ${when}`
    : `${scheduled.length} messages scheduled, next ${when}`;
};

export function ComposerScheduled() {
  const { now } = useChatDirectory();
  const { actions, state } = useConversationComposer();
  const { scheduled } = state;
  const next = scheduled[0];
  if (next === undefined) {
    return null;
  }
  const action = (label: string, run: (item: ScheduledMessage) => void) => (
    <button
      className={COMPOSER_STRIP_ACTION}
      disabled={state.scheduling}
      onClick={() => run(next)}
      onMouseDown={(event) => event.preventDefault()}
      type="button"
    >
      {label}
    </button>
  );
  return (
    <div className={COMPOSER_STRIP}>
      <ClockIcon />
      <span className="min-w-0 flex-1 truncate text-ink-secondary">
        {scheduledSummary(scheduled, now, browserTimeZone())}
      </span>
      {action("Edit", actions.editScheduled)}
      {action("Send now", actions.sendScheduledNow)}
      {action("Cancel", actions.cancelScheduled)}
    </div>
  );
}
