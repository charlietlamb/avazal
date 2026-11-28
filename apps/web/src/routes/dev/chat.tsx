import { createFileRoute } from "@tanstack/react-router";
import { validateChatSearch } from "@/chat/search/chat-search";
import { panesOf } from "@/chat/view/chat-panes";
import {
  type ChatSearch,
  type ChatSearchInput,
  chatView,
} from "@/chat/view/chat-view";
import { ChatPreview } from "@/components/dev/chat/chat-preview";
import {
  CHAT_FIXTURE_STATES,
  type ChatFixtureState,
} from "@/components/dev/chat/fixtures/chat-fixtures";
import {
  type AmbientScene,
  isAmbientScene,
} from "@/components/dev/chat/scenes/chat-ambient-scenes";
import {
  type ComposerScene,
  isComposerScene,
} from "@/components/dev/chat/scenes/chat-composer-scenes";
import {
  type DialogScene,
  type DialogState,
  isDialogScene,
} from "@/components/dev/chat/scenes/chat-dialog-scenes";
import {
  type ChatMessageScene,
  isChatMessageScene,
} from "@/components/dev/chat/scenes/chat-message-scenes";
import {
  isRunScene,
  type RunScene,
} from "@/components/dev/chat/scenes/chat-run-scenes";
import {
  isSurfaceScene,
  type SurfaceScene,
} from "@/components/dev/chat/scenes/chat-surface-scenes";

interface DevChatSearch extends ChatSearch {
  readonly ambient?: AmbientScene;
  readonly composer?: ComposerScene;
  readonly dialog?: DialogScene;
  readonly dialogState?: DialogState;
  readonly run?: RunScene;
  readonly scene?: ChatMessageScene;
  readonly state: ChatFixtureState;
  readonly surface?: SurfaceScene;
}

const isState = (value: unknown): value is ChatFixtureState =>
  CHAT_FIXTURE_STATES.some((state) => state === value);

export const Route = createFileRoute("/dev/chat")({
  ssr: false,
  validateSearch: (
    search: ChatSearchInput & {
      readonly ambient?: unknown;
      readonly composer?: unknown;
      readonly dialog?: unknown;
      readonly dialogState?: unknown;
      readonly run?: unknown;
      readonly scene?: unknown;
      readonly state?: unknown;
      readonly surface?: unknown;
    }
  ): DevChatSearch => ({
    ...validateChatSearch(search),
    ...(isAmbientScene(search.ambient) ? { ambient: search.ambient } : {}),
    ...(isDialogScene(search.dialog) ? { dialog: search.dialog } : {}),
    dialogState:
      search.dialogState === "pending" || search.dialogState === "failed"
        ? search.dialogState
        : "idle",
    ...(isChatMessageScene(search.scene) ? { scene: search.scene } : {}),
    ...(isRunScene(search.run) ? { run: search.run } : {}),
    ...(isComposerScene(search.composer) ? { composer: search.composer } : {}),
    state: isState(search.state) ? search.state : "design",
    ...(isSurfaceScene(search.surface) ? { surface: search.surface } : {}),
  }),
  component: DevChatRoute,
});

function DevChatRoute() {
  const search = Route.useSearch();
  return (
    <ChatPreview
      ambient={search.ambient ?? null}
      composer={search.composer ?? null}
      dialog={search.dialog ?? null}
      dialogState={search.dialogState ?? "idle"}
      key={`${search.ambient ?? ""}:${search.state}:${search.run ?? ""}:${search.scene ?? ""}:${search.composer ?? ""}:${search.surface ?? ""}:${search.dialog ?? ""}:${search.dialogState ?? ""}`}
      panes={panesOf(search)}
      run={search.run ?? null}
      scene={search.scene ?? null}
      state={search.state}
      surface={search.surface ?? null}
      view={chatView(search)}
    />
  );
}
