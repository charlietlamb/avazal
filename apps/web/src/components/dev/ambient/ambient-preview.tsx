import type { LabelView } from "@avazal/schema/ambient/api";
import { useQuery } from "@tanstack/react-query";
import { ambientLabelsQuery } from "@/ambient/ambient-labels";
import { FIXTURE_LABELS } from "@/components/dev/ambient/ambient-fixtures";
import { AmbientLabelsBody } from "@/components/dev/ambient/ambient-labels-body";
import type { AmbientState } from "@/components/dev/dev-states";

const FIXTURES: Readonly<
  Record<Exclude<AmbientState, "live">, readonly LabelView[]>
> = {
  labels: FIXTURE_LABELS,
  empty: [],
};

export function AmbientPreview({ state }: { readonly state: AmbientState }) {
  const live = useQuery({ ...ambientLabelsQuery, enabled: state === "live" });
  const labels = state === "live" ? live.data : FIXTURES[state];
  return (
    <main className="flex h-dvh flex-col gap-4 overflow-auto bg-background p-6">
      <header className="flex items-baseline gap-3">
        <h1 className="font-medium text-ink text-title">Ambient labels</h1>
        <p className="text-ink-muted text-label">
          Shadow mode · last 24 hours · {labels?.length ?? 0} labels
        </p>
      </header>
      <AmbientLabelsBody failed={live.isError} labels={labels} />
    </main>
  );
}
