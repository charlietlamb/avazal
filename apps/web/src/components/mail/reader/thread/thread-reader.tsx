import type { ThreadDetail } from "@avazal/schema/mail/ai";
import { localDateKey } from "@avazal/schema/time/zoned-time";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { threadTarget } from "@/access/share-targets";
import { offeredDay } from "@/calendar/events/offer-blocks";
import { localToday, mentionedDay } from "@/calendar/layout/calendar-layout";
import { ThreadDayPane } from "@/calendar/layout/thread-day-pane";
import { ShareAccess } from "@/components/access/share/share-access";
import { ReaderBackRow } from "@/components/mail/reader/reader-back-row";
import { ReaderFooter } from "@/components/mail/reader/reader-footer";
import { ReaderFrame } from "@/components/mail/reader/reader-frame";
import { ReaderSidePane } from "@/components/mail/reader/reader-side-pane";
import { ReaderSubject } from "@/components/mail/reader/reader-subject";
import { ThreadFooter } from "@/components/mail/reader/thread/thread-footer";
import { ThreadMessages } from "@/components/mail/reader/thread/thread-messages";
import { InviteCard } from "@/components/mail/scheduling/invite-card";
import { GmailSourceMark } from "@/components/mail/sidebar/gmail-source-mark";
import { browserTimeZone } from "@/lib/browser-time-zone";
import {
  draftState,
  draftView,
  liveDraftState,
} from "@/mail/drafts/draft-view";
import { footerHints, type ReaderMode } from "@/mail/reader/reader-hints";
import type { ReaderPosition } from "@/mail/reader/reader-position";
import { withPendingReplies } from "@/mail/sending/pending-replies";
import { useTrackedSends } from "@/mail/sending/use-tracked-sends";
import { useMailRoute } from "@/mail/state/mail-route";
import { isInFolder } from "@/mail/state/mail-view";
import { useDraftEditor, useMailUiSelect } from "@/mail/state/use-mail-ui";
import { useMailActions } from "@/mail/threads/mail-actions";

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
  const drafting = draftView(detail, drafts.requests[detail.thread.id], now);
  const fallback = draftState(drafting);
  const shareTarget = threadTarget(detail.thread);
  const mode: ReaderMode = loading
    ? { kind: "loading", tab: detail.thread.tab }
    : {
        kind: "thread",
        composing: presence?.focused ?? false,
        draft: liveDraftState(presence, fallback),
        followUp: drafting.kind === "write" && drafting.followUp,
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
      <ReaderSubject
        source={
          <GmailSourceMark
            account={ownerEmail}
            subject={detail.thread.subject}
          />
        }
        subject={detail.thread.subject}
      />
      {shareTarget === null ? null : (
        <div className="-mt-3 mb-3">
          <ShareAccess target={shareTarget} />
        </div>
      )}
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
          <ThreadFooter detail={detail} now={now} />
        </div>
      )}
    </ReaderFrame>
  );
}
