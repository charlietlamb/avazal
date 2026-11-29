import { createFileRoute } from "@tanstack/react-router";
import { SHARE_STATES, type ShareFixture } from "@/components/dev/dev-states";
import { SharePreviewPage } from "@/components/dev/share/share-preview-page";

const isState = (value: unknown): value is ShareFixture =>
  SHARE_STATES.some((state) => state === value);

export const Route = createFileRoute("/dev/share")({
  validateSearch: (search: {
    readonly state?: unknown;
  }): { readonly state: ShareFixture } => ({
    state: isState(search.state) ? search.state : "owner",
  }),
  component: DevShareRoute,
});

function DevShareRoute() {
  const { state } = Route.useSearch();
  return <SharePreviewPage key={state} state={state} />;
}
