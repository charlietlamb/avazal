import { RunPartView } from "@/features/triggers/run-part-view";
import { type RunPart, runPartKey } from "@/features/triggers/run-parts";

export function RunPartsView({
  parts,
}: {
  readonly parts: readonly RunPart[];
}) {
  return parts.map((part) => (
    <RunPartView key={runPartKey(part)} part={part} />
  ));
}
