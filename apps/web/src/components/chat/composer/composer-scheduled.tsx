import type { ScheduledMessage } from "@avazal/schema/chat-api";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/tooltip";
import type { ReactNode } from "react";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ComposerHeader } from "@/components/chat/composer/composer-header";
import { ComposerHeaderAction } from "@/components/chat/composer/composer-header-action";
import { ClockIcon } from "@/components/chat/composer/composer-icons";
import { useConversationComposer } from "@/components/chat/composer/conversation-composer-context";
import { scheduledFor } from "@/mail/schedule-label";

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

function ChangeScheduled({
  children,
  locked,
}: {
  readonly children: ReactNode;
  readonly locked: boolean;
}) {
  if (!locked) {
    return children;
  }
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="flex" />}>
        {children}
      </TooltipTrigger>
      <TooltipContent>Open in Slack to change this</TooltipContent>
    </Tooltip>
  );
}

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
