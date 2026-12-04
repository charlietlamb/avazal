import { cn } from "@avazal/ui/lib/utils";
import { Tag } from "@/components/tag/tag";
import { type RunPart, runPartKey } from "@/features/triggers/run-parts";
import { RunPerson } from "@/features/triggers/run-person";

function RunPartView({ part }: { readonly part: RunPart }) {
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

export function RunPartsView({
  parts,
}: {
  readonly parts: readonly RunPart[];
}) {
  return parts.map((part) => (
    <RunPartView key={runPartKey(part)} part={part} />
  ));
}
