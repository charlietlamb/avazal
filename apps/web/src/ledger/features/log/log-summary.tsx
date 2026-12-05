import type { SummaryPart } from "@/ledger/features/log/describe-event";
import { LogChip } from "@/ledger/features/log/log-chip";
import { LogLead } from "@/ledger/features/log/log-lead";

export function LogSummary({ part }: { readonly part: SummaryPart }) {
  if (part.kind === "word") {
    return (
      <div className="whitespace-pre text-ink-muted text-label/4.5">
        {part.text}
      </div>
    );
  }
  if (part.kind === "message") {
    return (
      <div className="line-clamp-1 min-w-0 grow basis-0 text-ellipsis whitespace-pre text-ink-body text-label/4.5 max-sm:basis-full">
        {part.text}
      </div>
    );
  }
  return (
    <LogChip title={part.text}>
      {part.lead ? <LogLead lead={part.lead} /> : null}
      <span className="truncate">{part.text}</span>
    </LogChip>
  );
}
