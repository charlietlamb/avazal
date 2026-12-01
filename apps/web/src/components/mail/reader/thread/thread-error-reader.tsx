import type { ThreadRow } from "@avazal/schema/mail/ai";
import { ReaderBar } from "@/components/mail/reader/reader-bar";
import { ThreadErrorCard } from "@/components/mail/reader/thread/thread-error-card";
import { ThreadMore } from "@/components/mail/reader/thread/thread-more";

export function ThreadErrorReader({
  account,
  error,
  row,
}: {
  readonly account: string | null;
  readonly error: unknown;
  readonly row: ThreadRow | null;
}) {
  return (
    <>
      <ReaderBar subject={row?.subject}>
        {row ? <ThreadMore account={account} thread={row} /> : null}
      </ReaderBar>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 [scrollbar-gutter:stable]">
        <ThreadErrorCard
          account={account}
          error={error}
          subject={row?.subject ?? ""}
        />
      </div>
    </>
  );
}
