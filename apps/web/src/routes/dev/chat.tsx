import { createFileRoute } from "@tanstack/react-router";
import { validateChatSearch } from "@/chat/search/chat-search";
import { panesOf } from "@/chat/view/chat-panes";
import { type ChatSearchInput, chatView } from "@/chat/view/chat-view";
import { ChatPreview } from "@/components/dev/chat/chat-preview";
import { CHAT_FIXTURE_STATES } from "@/components/dev/chat/fixtures/chat-fixtures";
import { isAmbientScene } from "@/components/dev/chat/scenes/chat-ambient-scenes";
import { isComposerScene } from "@/components/dev/chat/scenes/chat-composer-scenes";
import {
  type DialogState,
  isDialogScene,
} from "@/components/dev/chat/scenes/chat-dialog-scenes";
import { isChatMessageScene } from "@/components/dev/chat/scenes/chat-message-scenes";
import { isRunScene } from "@/components/dev/chat/scenes/chat-run-scenes";
import { isSurfaceScene } from "@/components/dev/chat/scenes/chat-surface-scenes";
import { searchStrings } from "@/components/dev/dev-states";
import { seedFixtureCrossLinks } from "@/components/dev/hooks/seed-fixture-cross-links";

const SCENE_KEYS = [
  "ambient",
  "composer",
  "dialog",
  "dialogState",
  "run",
  "scene",
  "state",
  "surface",
] as const;

type SceneKey = (typeof SCENE_KEYS)[number];

const sceneOf = <Scene extends string>(
  value: string | undefined,
  isScene: (value: unknown) => value is Scene
) => (isScene(value) ? value : null);

const fixtureState = (value: string | undefined) =>
  CHAT_FIXTURE_STATES.find((state) => state === value) ?? "design";

const dialogState = (value: string | undefined): DialogState =>
  value === "pending" || value === "failed" ? value : "idle";

export const Route = createFileRoute("/dev/chat")({
  validateSearch: (
    search: ChatSearchInput & Partial<Record<SceneKey, unknown>>
  ) => ({
    ...validateChatSearch(search),
    ...searchStrings(search, SCENE_KEYS),
  }),
  ssr: false,
  loader: ({ context }) => seedFixtureCrossLinks(context.fixtureClient),
  component: DevChatRoute,
});

function DevChatRoute() {
  const search = Route.useSearch();
  const scenes = {
    ambient: sceneOf(search.ambient, isAmbientScene),
    composer: sceneOf(search.composer, isComposerScene),
    dialog: sceneOf(search.dialog, isDialogScene),
    dialogState: dialogState(search.dialogState),
    run: sceneOf(search.run, isRunScene),
    scene: sceneOf(search.scene, isChatMessageScene),
    state: fixtureState(search.state),
    surface: sceneOf(search.surface, isSurfaceScene),
  };
  return (
    <ChatPreview
      {...scenes}
      key={Object.values(scenes).join(":")}
      panes={panesOf(search)}
      view={chatView(search)}
    />
  );
}
