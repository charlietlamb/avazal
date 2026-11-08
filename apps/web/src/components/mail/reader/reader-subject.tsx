import type { ReactNode } from "react";
import { displaySubject } from "@/mail/threads/thread-row-text";

export function ReaderSubject({
  source = null,
  subject,
}: {
  readonly source?: ReactNode;
  readonly subject: string;
}) {
  return (
    <div className="mb-5 flex items-start gap-2">
      {source}
      <h1
        className="min-w-0 flex-1 text-balance font-semibold text-ink text-subject leading-7 [overflow-wrap:anywhere]"
        data-design="subject"
      >
        {displaySubject(subject)}
      </h1>
    </div>
  );
}
