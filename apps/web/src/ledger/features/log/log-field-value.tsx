import { MonoText } from "@/ledger/components/mono-text/mono-text";
import { StateIcon } from "@/ledger/components/state-icon/state-icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import type { EventField } from "@/ledger/features/log/event-fields";
import { LogChip } from "@/ledger/features/log/log-chip";
import { SuggestedDot } from "@/ledger/features/suggestions/suggested-dot";

export function LogFieldValue({ field }: { readonly field: EventField }) {
  const [first = "", second = ""] = field.values;
  if (field.style === "chip") {
    return (
      <LogChip>
        <TruncatedText>{first}</TruncatedText>
      </LogChip>
    );
  }
  if (field.style === "suggested") {
    return (
      <div className="flex min-w-0 items-center gap-1.5 text-label/4.5">
        <SuggestedDot />
        <TruncatedText className="text-ink-muted">{first}</TruncatedText>
        <span className="text-ink-faint tabular-nums">{second}</span>
      </div>
    );
  }
  if (field.style === "mono") {
    return <MonoText>{first}</MonoText>;
  }
  if (field.style === "flow") {
    return (
      <>
        <MonoText>{first}</MonoText>
        <div className="px-1.5 text-ink-faint text-label/4.5">→</div>
        <MonoText>{second}</MonoText>
      </>
    );
  }
  return (
    <div className="flex min-w-0 items-center gap-1.5 text-ink text-label/4.5">
      {field.state ? <StateIcon state={field.state} /> : null}
      {first}
    </div>
  );
}
