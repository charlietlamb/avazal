import { createFileRoute } from "@tanstack/react-router";
import {
  type ChatSearch,
  type ChatSearchInput,
  chatView,
  validateChatSearch,
} from "@/chat/chat-view";
import {
  type ComposerScene,
  isComposerScene,
} from "@/components/dev/chat-composer-scenes";
import {
  CHAT_FIXTURE_STATES,
  type ChatFixtureState,
} from "@/components/dev/chat-fixtures";
import { ChatPreview } from "@/components/dev/chat-preview";

interface DevChatSearch extends ChatSearch {
  readonly composer?: ComposerScene;
  readonly state: ChatFixtureState;
}

const isState = (value: unknown): value is ChatFixtureState =>
  CHAT_FIXTURE_STATES.some((state) => state === value);

export const Route = createFileRoute("/dev/chat")({
  validateSearch: (
    search: ChatSearchInput & {
      readonly composer?: unknown;
      readonly state?: unknown;
    }
  ): DevChatSearch => ({
    ...validateChatSearch(search),
    ...(isComposerScene(search.composer) ? { composer: search.composer } : {}),
    state: isState(search.state) ? search.state : "design",
  }),
  component: DevChatRoute,
});

function DevChatRoute() {
  const search = Route.useSearch();
  return (
    <ChatPreview
      composer={search.composer ?? null}
      key={search.composer ?? ""}
      state={search.state}
      view={chatView(search)}
    />
  );
}
