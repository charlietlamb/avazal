import type { ScheduledMessage } from "@avazal/schema/chat/api/write";
import { ComposerHeader } from "@/components/chat/composer/frame/composer-header";
import { ComposerHeaderAction } from "@/components/chat/composer/frame/composer-header-action";
import { ClockIcon } from "@/components/chat/composer/frame/composer-icons";
import { ChangeScheduled } from "@/components/chat/composer/schedule/change-scheduled";
import { useConversationComposer } from "@/components/chat/composer/variants/conversation-composer-context";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { scheduledFor } from "@/mail/sending/schedule/schedule-label";

const scheduledSummary = (
  scheduled: readonly ScheduledMessage[],
  next: ScheduledMessage,
  now: Date,
  timeZone: string
) => {
  const label = scheduledFor(next.sendAt, now, timeZone);
  const when = `${label.charAt(0).toUpperCase()}${label.slice(1)}`;
  return scheduled.length === 1
    ? `1 message scheduled for ${when}`
    : `${scheduled.length} messages scheduled, next ${when}`;
};

export function ComposerScheduled() {
  const { now } = useChatDirectory();
  const { actions, state } = useConversationComposer();
  const next = state.scheduled[0];
  if (next === undefined) {
    return null;
  }
  return (
    <ComposerHeader>
      <ClockIcon />
      <span className="min-w-0 flex-1 truncate text-ink-secondary">
        {scheduledSummary(state.scheduled, next, now, browserTimeZone())}
      </span>
      <ChangeScheduled locked={next.threadUnknown === true}>
        <ComposerHeaderAction
          disabled={state.scheduling || next.threadUnknown === true}
          onClick={() => actions.editScheduled(next)}
        >
          Edit
        </ComposerHeaderAction>
        <ComposerHeaderAction
          disabled={state.scheduling || next.threadUnknown === true}
          onClick={() => actions.sendScheduledNow(next)}
        >
          Send now
        </ComposerHeaderAction>
      </ChangeScheduled>
      <ComposerHeaderAction
        disabled={state.scheduling}
        onClick={() => actions.cancelScheduled(next)}
      >
        Cancel
      </ComposerHeaderAction>
    </ComposerHeader>
  );
}
