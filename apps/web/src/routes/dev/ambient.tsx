import { createFileRoute } from "@tanstack/react-router";
import { AmbientPreview } from "@/components/dev/ambient/ambient-preview";
import { AMBIENT_STATES, type AmbientState } from "@/components/dev/dev-states";
import { PreviewStateNav } from "@/components/dev/preview-state-nav";

const isState = (value: unknown): value is AmbientState =>
  AMBIENT_STATES.some((state) => state === value);

export const Route = createFileRoute("/dev/ambient")({
  validateSearch: (search: {
    readonly state?: unknown;
  }): { readonly state: AmbientState } => ({
    state: isState(search.state) ? search.state : "labels",
  }),
  component: DevAmbientRoute,
  ssr: false,
});

function DevAmbientRoute() {
  const { state } = Route.useSearch();
  return (
    <>
      <AmbientPreview state={state} />
      <PreviewStateNav
        current={state}
        options={AMBIENT_STATES}
        to="/dev/ambient"
      />
    </>
  );
}
