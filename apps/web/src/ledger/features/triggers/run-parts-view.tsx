import { RunPartView } from "@/ledger/features/triggers/run-part-view";
import { type RunPart, runPartKey } from "@/ledger/features/triggers/run-parts";

export function RunPartsView({
  parts,
}: {
  readonly parts: readonly RunPart[];
}) {
  return parts.map((part) => (
    <RunPartView key={runPartKey(part)} part={part} />
  ));
}
