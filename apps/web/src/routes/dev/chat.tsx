import { createFileRoute } from "@tanstack/react-router";
import { panesOf } from "@/chat/chat-panes";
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
import {
  type ChatMessageScene,
  isChatMessageScene,
} from "@/components/dev/chat-message-scenes";
import { ChatPreview } from "@/components/dev/chat-preview";

interface DevChatSearch extends ChatSearch {
  readonly composer?: ComposerScene;
  readonly scene?: ChatMessageScene;
  readonly state: ChatFixtureState;
}

const isState = (value: unknown): value is ChatFixtureState =>
  CHAT_FIXTURE_STATES.some((state) => state === value);

export const Route = createFileRoute("/dev/chat")({
  validateSearch: (
    search: ChatSearchInput & {
      readonly composer?: unknown;
      readonly scene?: unknown;
      readonly state?: unknown;
    }
  ): DevChatSearch => ({
    ...validateChatSearch(search),
    ...(isChatMessageScene(search.scene) ? { scene: search.scene } : {}),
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
      key={`${search.scene ?? ""}:${search.composer ?? ""}`}
      panes={panesOf(search)}
      scene={search.scene ?? null}
      state={search.state}
      view={chatView(search)}
    />
  );
}
