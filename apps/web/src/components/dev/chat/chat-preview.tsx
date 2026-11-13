import { ChatWriteContext } from "@/chat/composer/sending/chat-write";
import { DirectoryBackendContext } from "@/chat/directory/directory-backend";
import type { ChatPanes } from "@/chat/view/chat-panes";
import type { ChatView } from "@/chat/view/chat-view";
import { ChatScreen } from "@/components/chat/shell/chat-screen";
import { DIALOG_BACKENDS } from "@/components/dev/chat/backends/chat-dialog-backend";
import { ChatDialogPreview } from "@/components/dev/chat/chat-dialog-preview";
import { ChatPreviewToolbar } from "@/components/dev/chat/chat-preview-toolbar";
import {
  BARE_STATES,
  CHAT_FIXTURE_NOW,
  CHAT_FIXTURE_TABS,
  type ChatFixtureState,
  chatFixtureData,
} from "@/components/dev/chat/fixtures/chat-fixtures";
import { SavedPreview } from "@/components/dev/chat/saved-preview";
import type { ComposerScene } from "@/components/dev/chat/scenes/chat-composer-scenes";
import type {
  DialogScene,
  DialogState,
} from "@/components/dev/chat/scenes/chat-dialog-scenes";
import {
  type ChatMessageScene,
  PREVIEW_ACTIONS,
  sceneUi,
} from "@/components/dev/chat/scenes/chat-message-scenes";
import type { SurfaceScene } from "@/components/dev/chat/scenes/chat-surface-scenes";
import { SurfacesPreview } from "@/components/dev/chat/surfaces-preview";
import { useComposerPreview } from "@/components/dev/chat/use-composer-preview";
import { EditingPreview } from "@/components/dev/editing-preview";
import { useFixtureAgents } from "@/components/dev/hooks/use-fixture-agents";
import { useFixtureCrossLinks } from "@/components/dev/hooks/use-fixture-cross-links";
import { useFixtureTyping } from "@/components/dev/hooks/use-fixture-typing";
import { DESIGN_USER } from "@/components/dev/preview-user";

const FIXTURE_MAIL_UNREAD = 4;

export function ChatPreview({
  composer,
  dialog = null,
  dialogState = "idle",
  panes,
  scene,
  state,
  surface = null,
  view,
}: {
  readonly composer: ComposerScene | null;
  readonly dialog?: DialogScene | null;
  readonly dialogState?: DialogState;
  readonly panes: ChatPanes;
  readonly scene: ChatMessageScene | null;
  readonly state: ChatFixtureState;
  readonly surface?: SurfaceScene | null;
  readonly view: ChatView;
}) {
  useFixtureCrossLinks();
  const preview = useComposerPreview(
    composer,
    chatFixtureData(state, view),
    view,
    CHAT_FIXTURE_NOW
  );
  const data = preview.data;
  useFixtureAgents(scene, data);
  useFixtureTyping(scene, data);
  const showToolbar = composer !== null || !BARE_STATES.has(state);
  return (
    <SavedPreview scene={scene} state={state}>
      <SurfacesPreview brokenImages={state === "image-error"} scene={surface}>
        <DirectoryBackendContext value={DIALOG_BACKENDS[dialogState]}>
          <ChatWriteContext value={preview.write}>
            <ChatScreen
              actions={PREVIEW_ACTIONS}
              data={data}
              mailUnread={FIXTURE_MAIL_UNREAD}
              messageUi={sceneUi(data, scene)}
              now={CHAT_FIXTURE_NOW}
              panes={panes}
              previewTabs={CHAT_FIXTURE_TABS}
              user={DESIGN_USER}
              view={view}
              withFiles={false}
            >
              {dialog === null ? null : (
                <ChatDialogPreview
                  messages={data.messages.data?.messages ?? []}
                  scene={dialog}
                  state={dialogState}
                />
              )}
            </ChatScreen>
            {composer === "editing" ? <EditingPreview data={data} /> : null}
            {showToolbar ? (
              <ChatPreviewToolbar
                composer={composer}
                state={state}
                threadRoot={
                  data.messages.data?.messages.find(
                    (message) => (message.thread?.replyCount ?? 0) > 0
                  )?.id ?? null
                }
              />
            ) : null}
          </ChatWriteContext>
        </DirectoryBackendContext>
      </SurfacesPreview>
    </SavedPreview>
  );
}
