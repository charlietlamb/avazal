import type { ThreadDetail } from "@avazal/schema/mail-ai";
import { NoReplyBar } from "@/components/mail/no-reply-bar";
import { SkippedBar } from "@/components/mail/skipped-bar";
import { WaitingLine } from "@/components/mail/waiting-line";
import { firstName } from "@/mail/addresses";
import { counterpart, type Owner } from "@/mail/people";
import { readerFooter } from "@/mail/reader-footer";

export function ThreadFooter({
  detail,
  now,
  owner,
}: {
  readonly detail: ThreadDetail;
  readonly now: Date;
  readonly owner: Owner;
}) {
  const footer = readerFooter(detail);
  switch (footer.kind) {
    case "skipped":
      return <SkippedBar detail={detail} />;
    case "noReply":
      return <NoReplyBar detail={detail} />;
    case "waiting":
      return (
        <WaitingLine
          name={firstName(counterpart(detail.messages, owner)?.name ?? "them")}
          now={now}
          waiting={footer.waiting}
        />
      );
    default:
      return null;
  }
}
