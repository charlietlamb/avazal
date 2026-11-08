import type { ThreadRow } from "@avazal/schema/mail/ai";
import { ReaderBackRow } from "@/components/mail/reader/reader-back-row";
import { ReaderFooter } from "@/components/mail/reader/reader-footer";
import { ReaderFrame } from "@/components/mail/reader/reader-frame";
import { ReaderSubject } from "@/components/mail/reader/reader-subject";
import { ThreadErrorCard } from "@/components/mail/reader/thread/thread-error-card";
import { GmailSourceMark } from "@/components/mail/sidebar/gmail-source-mark";
import { footerHints } from "@/mail/reader/reader-hints";
import type { ReaderPosition } from "@/mail/reader/reader-position";

const ERROR_HINTS = footerHints({ kind: "error" });

export function ThreadErrorReader({
  account,
  backLabel,
  error,
  position,
  row,
}: {
  readonly account: string | null;
  readonly backLabel: string;
  readonly error: unknown;
  readonly position: ReaderPosition | null;
  readonly row: ThreadRow | null;
}) {
  return (
    <ReaderFrame footer={<ReaderFooter hints={ERROR_HINTS} />}>
      <ReaderBackRow label={backLabel} position={position} />
      {row ? (
        <ReaderSubject
          source={<GmailSourceMark account={account} subject={row.subject} />}
          subject={row.subject}
        />
      ) : null}
      <ThreadErrorCard
        account={account}
        error={error}
        subject={row?.subject ?? ""}
      />
    </ReaderFrame>
  );
}
