import { createFileRoute } from "@tanstack/react-router";
import { isDesignState } from "@/components/dev/design/design-preview";
import { isDesignScene } from "@/components/dev/design/design-scenes";
import { seedDesignFixtureData } from "@/components/dev/design/use-design-fixture-data";
import {
  FIXTURE_STATES,
  type FixtureState,
  searchStrings,
} from "@/components/dev/dev-states";
import { seedFixtureAttachmentImages } from "@/components/dev/mail/fixtures/mail-fixture-images";
import { seedFixtureSenders } from "@/components/dev/mail/fixtures/mail-fixture-senders";
import { seedComposeEdgeFixture } from "@/components/dev/mail/fixtures/mail-fixtures-compose-states";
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
  loaderDeps: ({ search }) => ({ state: search.state }),
  loader: ({ context: { fixtureClient }, deps: { state } }) => {
    if (isDesignState(state)) {
      seedDesignFixtureData(fixtureClient, state);
    } else if (state === "send-as") {
      seedFixtureSenders(fixtureClient);
    } else if (state === "compose-edge") {
      seedComposeEdgeFixture(fixtureClient);
    } else if (state === "thread-attachments") {
      seedFixtureAttachmentImages(fixtureClient);
    }
  },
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
