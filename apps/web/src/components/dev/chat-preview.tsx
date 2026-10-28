import type { ChatPanes } from "@/chat/chat-panes";
import type { ChatView } from "@/chat/chat-view";
import { ChatWriteContext } from "@/chat/composer/chat-write";
import { DirectoryBackendContext } from "@/chat/directory-backend";
import { ChatScreen } from "@/components/chat/chat-screen";
import type { ComposerScene } from "@/components/dev/chat-composer-scenes";
import { DIALOG_BACKENDS } from "@/components/dev/chat-dialog-backend";
import { ChatDialogPreview } from "@/components/dev/chat-dialog-preview";
import type {
  DialogScene,
  DialogState,
} from "@/components/dev/chat-dialog-scenes";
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
import type { SurfaceScene } from "@/components/dev/chat-surface-scenes";
import { EditingPreview } from "@/components/dev/editing-preview";
import { DESIGN_USER } from "@/components/dev/preview-user";
import { SavedPreview } from "@/components/dev/saved-preview";
import { SurfacesPreview } from "@/components/dev/surfaces-preview";
import { useComposerPreview } from "@/components/dev/use-composer-preview";
import { useFixtureCrossLinks } from "@/components/dev/use-fixture-cross-links";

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
            {(state === "design" ||
              state === "paper" ||
              state === "channel-empty" ||
              state === "types" ||
              state === "image-error") &&
            composer === null ? null : (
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
        </DirectoryBackendContext>
      </SurfacesPreview>
    </SavedPreview>
  );
}
