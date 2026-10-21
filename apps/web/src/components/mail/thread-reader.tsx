import type {
  SmartLabel,
  ThreadDetail,
  ThreadRow,
} from "@avazal/schema/mail-ai";
import { browserTimeZone, localDateKey } from "@avazal/schema/zoned-time";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { localToday, mentionedDay } from "@/calendar/calendar-layout";
import { offeredDay } from "@/calendar/offer-blocks";
import { ThreadDayPane } from "@/calendar/thread-day-pane";
import { InviteCard } from "@/components/mail/invite-card";
import { ReaderBar } from "@/components/mail/reader-bar";
import { ReaderSidePane } from "@/components/mail/reader-side-pane";
import { RescueNotice } from "@/components/mail/rescue-notice";
import { ThreadFooter } from "@/components/mail/thread-footer";
import { ThreadMessages } from "@/components/mail/thread-messages";
import { useMailRoute } from "@/mail/mail-route";
import { isInFolder } from "@/mail/mail-view";
import { withPendingReplies } from "@/mail/pending-replies";
import { useMailUiSelect } from "@/mail/use-mail-ui";
import { useTrackedSends } from "@/mail/use-tracked-sends";

const ARTICLE =
  "group/article min-h-0 flex-1 overflow-y-auto px-8 pt-8 pb-10 [overflow-anchor:none] md:px-10";
const COLUMN = "mx-auto flex w-full max-w-[720px] flex-col gap-5";

export function ThreadReader({
  detail,
  labels,
  loading,
  now,
  ownerEmail,
  threads,
}: {
  readonly detail: ThreadDetail;
  readonly labels: readonly SmartLabel[];
  readonly loading: boolean;
  readonly now: Date;
  readonly ownerEmail: string | null;
  readonly threads: readonly ThreadRow[];
}) {
  const owner = { email: ownerEmail };
  const rescue = isInFolder(useMailRoute().view, "rescue");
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
      owner={owner}
      sendingIds={shown.sendingIds}
    />
  );
  return (
    <>
      <ReaderBar detail={detail} labels={labels} threads={threads} />
      <div className="flex min-h-0 flex-1">
        <article className={ARTICLE} key={detail.thread.id}>
          <div className={COLUMN}>
            {rescue ? <RescueNotice detail={detail} /> : null}
            <h1 className="text-balance font-semibold text-[24px] text-ink leading-[30px] tracking-[-0.02em] [overflow-wrap:anywhere]">
              {detail.thread.subject || "(no subject)"}
            </h1>
            {loading ? <SkeletonScope>{messages}</SkeletonScope> : messages}
            {loading ? null : (
              <div
                className="flex flex-col gap-2 empty:hidden group-has-[[data-newest]_[data-measuring]]/article:hidden"
                data-footer
              >
                {detail.draft?.acceptance ? (
                  <InviteCard
                    acceptance={detail.draft.acceptance}
                    draftId={detail.draft.id}
                  />
                ) : null}
                <ThreadFooter detail={detail} now={now} owner={owner} />
              </div>
            )}
          </div>
        </article>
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
    </>
  );
}
