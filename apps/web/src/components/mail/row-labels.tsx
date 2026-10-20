import type { SmartLabel } from "@avazal/schema/mail-ai";
import { LabelDot } from "@/components/mail/label-dot";

export function RowLabels({
  labels,
}: {
  readonly labels: readonly SmartLabel[];
}) {
  if (labels.length === 0) {
    return <span aria-hidden className="w-1.5 shrink-0" />;
  }
  const names = labels.map((label) => label.name).join(", ");
  return (
    <span className="flex shrink-0 items-center gap-[3px]" title={names}>
      <span className="sr-only">Labeled {names}</span>
      {labels.map((label) => (
        <LabelDot className="size-1.5" color={label.color} key={label.id} />
      ))}
    </span>
  );
}
