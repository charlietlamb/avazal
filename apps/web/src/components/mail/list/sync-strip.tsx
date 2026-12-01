import type { InboxMailbox } from "@avazal/schema/mail/api/inbox";
import { ProgressRing } from "@/components/mail/sending/progress-ring";
import { type FirstSync, importProgress } from "@/mail/data/mailbox-status";

const LABELS: Record<FirstSync, string> = {
  importing: "Importing the last 30 days",
  sorting: "Sorting your mail",
};

const COUNT = new Intl.NumberFormat("en-US");

export function SyncStrip({
  mailboxes,
  phase,
}: {
  readonly mailboxes: readonly InboxMailbox[];
  readonly phase: FirstSync;
}) {
  const progress = importProgress(mailboxes);
  return (
    <div
      aria-live="polite"
      className="flex h-10 items-center gap-2.5 px-2"
      data-design="sync-strip"
      role="status"
    >
      <ProgressRing
        progress={
          progress === null ? undefined : progress.sorted / progress.total
        }
      />
      <span className="font-medium text-ink text-label leading-4.5">
        {LABELS[phase]}
      </span>
      {progress === null ? null : (
        <>
          <span
            aria-hidden="true"
            className="h-0.75 w-40 shrink-0 overflow-hidden rounded-full bg-border"
          >
            <span
              className="block h-full rounded-full bg-ink"
              style={{ width: `${(progress.sorted / progress.total) * 100}%` }}
            />
          </span>
          <span className="ml-auto text-ink-muted text-xs tabular-nums leading-4">
            {COUNT.format(progress.sorted)} of {COUNT.format(progress.total)}
          </span>
        </>
      )}
    </div>
  );
}
