import type { ThreadDetail } from "@avazal/schema/mail/ai";
import { localDateKey } from "@avazal/schema/time/zoned-time";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { Fragment } from "react";
import { offeredDay } from "@/calendar/events/offer-blocks";
import { localToday, mentionedDay } from "@/calendar/layout/calendar-layout";
import { ThreadDayPane } from "@/calendar/layout/thread-day-pane";
import { ReaderBar } from "@/components/mail/reader/reader-bar";
import { ReaderSidePane } from "@/components/mail/reader/reader-side-pane";
import { ThreadDoneButton } from "@/components/mail/reader/thread/thread-done-button";
import { ThreadFooter } from "@/components/mail/reader/thread/thread-footer";
import { ThreadMessages } from "@/components/mail/reader/thread/thread-messages";
import { ThreadMore } from "@/components/mail/reader/thread/thread-more";
import { ThreadStream } from "@/components/mail/reader/thread/thread-stream";
import { InviteCard } from "@/components/mail/scheduling/invite-card";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { withPendingReplies } from "@/mail/sending/pending-replies";
import { useTrackedSends } from "@/mail/sending/use-tracked-sends";
import { useMailUiSelect } from "@/mail/state/use-mail-ui";

export function ThreadReader({
  detail,
  loading,
  now,
  ownerEmail,
}: {
  readonly detail: ThreadDetail;
  readonly loading: boolean;
  readonly now: Date;
  readonly ownerEmail: string | null;
}) {
  const sends = useTrackedSends();
  const shown = withPendingReplies(
    detail.messages,
    sends.values(),
    detail.thread.id
  );
  const paneOpen = useMailUiSelect((state) => state.paneOpen);
  const timeZone = browserTimeZone();
  const today = localToday(now, timeZone);
  const times = detail.draft?.times ?? null;
  const day =
    offeredDay(times, timeZone) ??
    mentionedDay(shown.messages.at(-1)?.text ?? "", now, timeZone) ??
    today;
  const messages = (
    <ThreadMessages
      messages={shown.messages}
      now={now}
      owner={{ email: ownerEmail }}
      sendingIds={shown.sendingIds}
    />
  );
  return (
    <Fragment key={detail.thread.id}>
      <ReaderBar subject={detail.thread.subject}>
        <ThreadDoneButton />
        <ThreadMore account={ownerEmail} thread={detail.thread} />
      </ReaderBar>
      <div className="flex min-h-0 flex-1">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <ThreadStream key={loading ? "loading" : "loaded"}>
            {loading ? <SkeletonScope>{messages}</SkeletonScope> : messages}
          </ThreadStream>
          {loading ? null : (
            <div
              className="flex shrink-0 flex-col gap-2 px-4 pb-4 empty:hidden"
              data-footer
            >
              {detail.draft?.acceptance ? (
                <InviteCard
                  acceptance={detail.draft.acceptance}
                  draftId={detail.draft.id}
                />
              ) : null}
              <ThreadFooter detail={detail} now={now} />
            </div>
          )}
        </div>
        {paneOpen ? (
          <ReaderSidePane label="Calendar">
            <ThreadDayPane
              initialDay={day}
              key={`${detail.thread.id}:${localDateKey(day)}`}
              times={times}
              today={today}
            />
          </ReaderSidePane>
        ) : null}
      </div>
    </Fragment>
  );
}
