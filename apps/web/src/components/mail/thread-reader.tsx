import type { ThreadDetail } from "@avazal/schema/mail/ai";
import { localDateKey } from "@avazal/schema/time/zoned-time";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { localToday, mentionedDay } from "@/calendar/calendar-layout";
import { offeredDay } from "@/calendar/offer-blocks";
import { ThreadDayPane } from "@/calendar/thread-day-pane";
import { GmailSourceMark } from "@/components/mail/gmail-source-mark";
import { InviteCard } from "@/components/mail/invite-card";
import { ReaderBackRow } from "@/components/mail/reader-back-row";
import { ReaderFooter } from "@/components/mail/reader-footer";
import { ReaderFrame } from "@/components/mail/reader-frame";
import { ReaderSidePane } from "@/components/mail/reader-side-pane";
import { ReaderSubject } from "@/components/mail/reader-subject";
import { RescueNotice } from "@/components/mail/rescue-notice";
import { ThreadFooter } from "@/components/mail/thread-footer";
import { ThreadMessages } from "@/components/mail/thread-messages";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { draftState, draftView, liveDraftState } from "@/mail/draft-view";
import { useMailActions } from "@/mail/mail-actions";
import { useMailRoute } from "@/mail/mail-route";
import { isInFolder } from "@/mail/mail-view";
import { withPendingReplies } from "@/mail/pending-replies";
import { footerHints, type ReaderMode } from "@/mail/reader-hints";
import type { ReaderPosition } from "@/mail/reader-position";
import { useDraftEditor, useMailUiSelect } from "@/mail/use-mail-ui";
import { useTrackedSends } from "@/mail/use-tracked-sends";

export function ThreadReader({
  backLabel,
  detail,
  loading,
  now,
  ownerEmail,
  position,
}: {
  readonly backLabel: string;
  readonly detail: ThreadDetail;
  readonly loading: boolean;
  readonly now: Date;
  readonly ownerEmail: string | null;
  readonly position: ReaderPosition | null;
}) {
  const owner = { email: ownerEmail };
  const { view } = useMailRoute();
  const rescue = isInFolder(view, "rescue");
  const { drafts } = useMailActions();
  const editor = useDraftEditor();
  const sends = useTrackedSends();
  const shown = withPendingReplies(
    detail.messages,
    sends.values(),
    detail.thread.id
  );
  const paneOpen = useMailUiSelect((state) => state.paneOpen);
  const presence = useMailUiSelect((state) => state.draft);
  const timeZone = browserTimeZone();
  const today = localToday(now, timeZone);
  const times = detail.draft?.times ?? null;
  const day =
    offeredDay(times, timeZone) ??
    mentionedDay(shown.messages.at(-1)?.text ?? "", now, timeZone) ??
    today;
  const fallback = draftState(
    draftView(detail, drafts.requests[detail.thread.id], now)
  );
  const mode: ReaderMode = loading
    ? { kind: "loading", tab: detail.thread.tab }
    : {
        kind: "thread",
        composing: presence?.focused ?? false,
        draft: liveDraftState(presence, fallback),
        inDrafts: isInFolder(view, "drafts"),
        tab: detail.thread.tab,
      };
  const messages = (
    <ThreadMessages
      messages={shown.messages}
      now={now}
      owner={owner}
      sendingIds={shown.sendingIds}
    />
  );
  return (
    <ReaderFrame
      aside={
        paneOpen ? (
          <ReaderSidePane label="Calendar">
            <ThreadDayPane
              initialDay={day}
              key={`${detail.thread.id}:${localDateKey(day)}`}
              times={times}
              today={today}
            />
          </ReaderSidePane>
        ) : null
      }
      footer={
        <ReaderFooter
          hints={footerHints(mode)}
          onSchedule={(at) => editor.current?.schedule(at)}
        />
      }
      key={detail.thread.id}
    >
      <ReaderBackRow label={backLabel} position={position} />
      {rescue ? (
        <div className="mb-5">
          <RescueNotice detail={detail} />
        </div>
      ) : null}
      <ReaderSubject
        source={
          <GmailSourceMark
            account={ownerEmail}
            subject={detail.thread.subject}
          />
        }
        subject={detail.thread.subject}
      />
      <div className="mb-5">
        {loading ? <SkeletonScope>{messages}</SkeletonScope> : messages}
      </div>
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
    </ReaderFrame>
  );
}
