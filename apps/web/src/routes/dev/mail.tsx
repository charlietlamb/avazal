import { createFileRoute } from "@tanstack/react-router";
import { FIXTURE_STATES, type FixtureState } from "@/components/dev/dev-states";
import { MailPreview } from "@/components/dev/mail-preview";
import {
  type MailSearch,
  type MailSearchInput,
  mailView,
  validateMailSearch,
} from "@/mail/mail-search";

interface DevMailSearch extends MailSearch {
  readonly state: FixtureState;
}

const isFixtureState = (value: unknown): value is FixtureState =>
  FIXTURE_STATES.some((state) => state === value);

export const Route = createFileRoute("/dev/mail")({
  validateSearch: (
    search: MailSearchInput & { readonly state?: unknown }
  ): DevMailSearch => ({
    ...validateMailSearch(search),
    state: isFixtureState(search.state) ? search.state : "default",
  }),
  component: DevMailRoute,
});

function DevMailRoute() {
  const search = Route.useSearch();
  return (
    <MailPreview
      compose={search.compose ?? null}
      key={search.state}
      sendId={search.send ?? null}
      state={search.state}
      threadId={search.thread ?? null}
      view={mailView(search)}
    />
  );
}
