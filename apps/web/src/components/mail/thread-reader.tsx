import type {
  SmartLabel,
  ThreadDetail,
  ThreadRow,
} from "@avazal/schema/mail-ai";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { mentionedDay } from "@/calendar/calendar-layout";
import { offeredDay } from "@/calendar/offer-blocks";
import { ThreadDayPane } from "@/calendar/thread-day-pane";
import { InviteCard } from "@/components/mail/invite-card";
import { ReaderBar } from "@/components/mail/reader-bar";
import { RescueNotice } from "@/components/mail/rescue-notice";
import { ThreadFooter } from "@/components/mail/thread-footer";
import { ThreadMessages } from "@/components/mail/thread-messages";
import { useMailRoute } from "@/mail/mail-route";
import { isInFolder } from "@/mail/mail-view";
import { withPendingReplies } from "@/mail/pending-replies";
import { useTrackedSends } from "@/mail/use-tracked-sends";

const ARTICLE =
  "group/article flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-8 pt-8 pb-10 [overflow-anchor:none] xl:pr-[120px] xl:pl-10";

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
  const timeZone = browserTimeZone();
  const times = detail.draft?.times ?? null;
  const day =
    offeredDay(times, timeZone) ??
    mentionedDay(shown.messages.at(-1)?.text ?? "", now, timeZone);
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
        </article>
        {day === undefined ? null : <ThreadDayPane day={day} times={times} />}
      </div>
    </>
  );
}
