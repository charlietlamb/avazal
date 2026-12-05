import { MonoText } from "@/ledger/components/mono-text/mono-text";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import type { EventField } from "@/ledger/features/log/event-fields";
import { LogChip } from "@/ledger/features/log/log-chip";

export function LogFieldValue({ field }: { readonly field: EventField }) {
  const [first = "", second = ""] = field.values;
  if (field.style === "chip") {
    return (
      <LogChip>
        <TruncatedText>{first}</TruncatedText>
      </LogChip>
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
  return <div className="text-ink text-label/4.5">{first}</div>;
}
