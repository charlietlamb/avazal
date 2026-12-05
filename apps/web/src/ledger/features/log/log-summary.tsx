import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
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
      <TruncatedText className="grow basis-0 text-ink-body text-label/4.5 max-sm:basis-full">
        {part.text}
      </TruncatedText>
    );
  }
  return (
    <LogChip>
      {part.lead ? <LogLead lead={part.lead} /> : null}
      <TruncatedText>{part.text}</TruncatedText>
    </LogChip>
  );
}
