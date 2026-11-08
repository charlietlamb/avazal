import { createFileRoute } from "@tanstack/react-router";
import {
  type DesignScene,
  isDesignScene,
} from "@/components/dev/design/design-scenes";
import { FIXTURE_STATES, type FixtureState } from "@/components/dev/dev-states";
import { MailPreview } from "@/components/dev/mail/mail-preview";
import {
  type MailSearch,
  type MailSearchInput,
  mailView,
  validateMailSearch,
} from "@/mail/data/mail-search";

interface DevMailSearch extends MailSearch {
  readonly scene?: DesignScene;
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
    ...(isDesignScene(search.scene) ? { scene: search.scene } : {}),
    state: isFixtureState(search.state) ? search.state : "default",
  }),
  component: DevMailRoute,
});

function DevMailRoute() {
  const search = Route.useSearch();
  return (
    <MailPreview
      compose={search.compose ?? null}
      key={`${search.state}:${search.scene ?? ""}`}
      scene={search.scene ?? null}
      sendId={search.send ?? null}
      state={search.state}
      threadId={search.thread ?? null}
      view={mailView(search)}
    />
  );
}
