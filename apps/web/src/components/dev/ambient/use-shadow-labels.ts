import type { ShadowLabel } from "@avazal/schema/ambient/api";
import { useQuery } from "@tanstack/react-query";
import { SAMPLE_LABELS } from "@/components/dev/ambient/shadow-label-fixtures";
import { shadowLabelsQuery } from "@/components/dev/ambient/shadow-labels-query";
import type { AmbientState } from "@/components/dev/dev-states";

const NONE: readonly ShadowLabel[] = [];

const FIXTURES: Readonly<
  Record<Exclude<AmbientState, "live">, readonly ShadowLabel[]>
> = {
  sample: SAMPLE_LABELS,
  empty: NONE,
};

export const useShadowLabels = (state: AmbientState) => {
  const live = useQuery({ ...shadowLabelsQuery(), enabled: state === "live" });
  if (state !== "live") {
    return { labels: FIXTURES[state], pending: false, failed: false };
  }
  return {
    labels: live.data ?? NONE,
    pending: live.isPending,
    failed: live.isError,
  };
};
