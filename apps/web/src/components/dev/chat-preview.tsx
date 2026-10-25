import type { ChatView } from "@/chat/chat-view";
import { ChatWriteContext } from "@/chat/composer/chat-write";
import { ChatScreen } from "@/components/chat/chat-screen";
import type { ComposerScene } from "@/components/dev/chat-composer-scenes";
import {
  CHAT_FIXTURE_NOW,
  CHAT_FIXTURE_TABS,
  type ChatFixtureState,
  chatFixtureData,
} from "@/components/dev/chat-fixtures";
import {
  type ChatMessageScene,
  PREVIEW_ACTIONS,
  sceneUi,
} from "@/components/dev/chat-message-scenes";
import { ChatPreviewToolbar } from "@/components/dev/chat-preview-toolbar";
import { EditingPreview } from "@/components/dev/editing-preview";
import { DESIGN_USER } from "@/components/dev/preview-user";
import { useComposerPreview } from "@/components/dev/use-composer-preview";

const TABS = {
  fallback: CHAT_FIXTURE_TABS,
  storageKey: "avazal:dev-chat-tabs",
} as const;

export function ChatPreview({
  composer,
  scene,
  state,
  view,
}: {
  readonly composer: ComposerScene | null;
  readonly scene: ChatMessageScene | null;
  readonly state: ChatFixtureState;
  readonly view: ChatView;
}) {
  const preview = useComposerPreview(
    composer,
    chatFixtureData(state, view),
    view,
    CHAT_FIXTURE_NOW
  );
  const data = preview.data;
  return (
    <ChatWriteContext value={preview.write}>
      <ChatScreen
        actions={PREVIEW_ACTIONS}
        data={data}
        messageUi={sceneUi(data, scene)}
        now={CHAT_FIXTURE_NOW}
        tabs={TABS}
        user={DESIGN_USER}
        view={view}
        withFiles={false}
      />
      {composer === "editing" ? <EditingPreview data={data} /> : null}
      {state === "design" && composer === null ? null : (
        <ChatPreviewToolbar
          composer={composer}
          state={state}
          threadRoot={
            data.messages.data?.messages.find(
              (message) => (message.thread?.replyCount ?? 0) > 0
            )?.id ?? null
          }
        />
      )}
    </ChatWriteContext>
  );
}
