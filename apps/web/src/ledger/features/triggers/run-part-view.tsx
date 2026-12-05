import { cn } from "@avazal/ui/lib/utils";
import { Tag } from "@/ledger/components/tag/tag";
import type { RunPart } from "@/ledger/features/triggers/run-parts";
import { RunPerson } from "@/ledger/features/triggers/run-person";

export function RunPartView({ part }: { readonly part: RunPart }) {
  if (part.kind === "person") {
    return <RunPerson person={part.person} />;
  }
  if (part.kind === "tag") {
    return <Tag>{part.text}</Tag>;
  }
  return (
    <span
      className={cn(
        "whitespace-pre text-ink-muted text-label/4.5",
        part.error && "text-destructive"
      )}
    >
      {part.text}
    </span>
  );
}
