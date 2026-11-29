import { createFileRoute } from "@tanstack/react-router";
import { isDesignScene } from "@/components/dev/design/design-scenes";
import {
  FIXTURE_STATES,
  type FixtureState,
  searchStrings,
} from "@/components/dev/dev-states";
import { MailPreview } from "@/components/dev/mail/mail-preview";
import {
  type MailSearch,
  type MailSearchInput,
  mailView,
  validateMailSearch,
} from "@/mail/data/mail-search";

interface DevMailSearch extends MailSearch {
  readonly scene?: string;
  readonly state: FixtureState;
}

const isFixtureState = (value: unknown): value is FixtureState =>
  FIXTURE_STATES.some((state) => state === value);

export const Route = createFileRoute("/dev/mail")({
  validateSearch: (
    search: MailSearchInput & {
      readonly scene?: unknown;
      readonly state?: unknown;
    }
  ): DevMailSearch => ({
    ...validateMailSearch(search),
    ...searchStrings(search, ["scene"]),
    state: isFixtureState(search.state) ? search.state : "default",
  }),
  component: DevMailRoute,
});

function DevMailRoute() {
  const search = Route.useSearch();
  const scene = isDesignScene(search.scene) ? search.scene : null;
  return (
    <MailPreview
      compose={search.compose ?? null}
      key={`${search.state}:${scene ?? ""}`}
      scene={scene}
      sendId={search.send ?? null}
      state={search.state}
      threadId={search.thread ?? null}
      view={mailView(search)}
    />
  );
}
