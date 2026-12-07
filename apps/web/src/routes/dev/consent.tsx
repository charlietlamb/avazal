import { createFileRoute } from "@tanstack/react-router";
import { ConsentPreview } from "@/components/dev/consent/consent-preview";
import { CONSENT_STATES, type ConsentState } from "@/components/dev/dev-states";
import { PreviewStateNav } from "@/components/dev/preview-state-nav";

const isState = (value: unknown): value is ConsentState =>
  CONSENT_STATES.some((state) => state === value);

export const Route = createFileRoute("/dev/consent")({
  validateSearch: (search: {
    readonly state?: unknown;
  }): { readonly state: ConsentState } => ({
    state: isState(search.state) ? search.state : "default",
  }),
  component: DevConsentRoute,
});

function DevConsentRoute() {
  const { state } = Route.useSearch();
  return (
    <>
      <ConsentPreview key={state} state={state} />
      <PreviewStateNav
        current={state}
        options={CONSENT_STATES}
        to="/dev/consent"
      />
    </>
  );
}
