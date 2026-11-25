import type { ShadowLabel } from "@avazal/schema/ambient/api";
import { MessageType } from "@avazal/schema/ambient/classification";
import { typeName } from "@/components/dev/ambient/type-name";

export function ShadowSummary({
  labels,
}: {
  readonly labels: readonly ShadowLabel[];
}) {
  const matched = labels.filter((label) => label.matches.length > 0).length;
  const parts = [
    ...MessageType.literals.map(
      (type) =>
        `${labels.filter((label) => label.type === type).length} ${typeName(type)}`
    ),
    `${matched} matched`,
  ];
  return (
    <p className="text-ink-muted text-xs tabular-nums">{parts.join(" · ")}</p>
  );
}
