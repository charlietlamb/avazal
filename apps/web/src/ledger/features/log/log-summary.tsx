import { LockSimpleIcon } from "@phosphor-icons/react";
import { StateIcon } from "@/ledger/components/state-icon/state-icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import type { SummaryPart } from "@/ledger/features/log/describe-event";
import { LogChip } from "@/ledger/features/log/log-chip";
import { TruncatedMessage } from "@/ledger/features/timeline/truncated-message";

const TEXT = "grow basis-0 text-ink-body text-label/4.5 max-sm:basis-full";

export function LogSummary({ part }: { readonly part: SummaryPart }) {
  if (part.kind === "word") {
    return (
      <div className="whitespace-pre text-ink-muted text-label/4.5">
        {part.text}
      </div>
    );
  }
  if (part.kind === "message") {
    return <TruncatedMessage className={TEXT} text={part.text} />;
  }
  if (part.kind === "title") {
    return <TruncatedText className={TEXT}>{part.text}</TruncatedText>;
  }
  return (
    <LogChip>
      {part.state ? <StateIcon className="-ml-0.5" state={part.state} /> : null}
      {part.locked ? (
        <LockSimpleIcon
          aria-label="Private"
          className="-ml-0.5 shrink-0 text-icon"
          size={12}
          weight="bold"
        />
      ) : null}
      <TruncatedText>{part.text}</TruncatedText>
    </LogChip>
  );
}
