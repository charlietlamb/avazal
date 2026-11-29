import { RunActionsOverride } from "@/agents/use-run-actions";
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
import { fixtureThreadRoot } from "@/components/dev/chat/fixtures/fixture-thread-root";
import { SavedPreview } from "@/components/dev/chat/saved-preview";
import type { AmbientScene } from "@/components/dev/chat/scenes/chat-ambient-scenes";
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
import type { RunScene } from "@/components/dev/chat/scenes/chat-run-scenes";
import type { SurfaceScene } from "@/components/dev/chat/scenes/chat-surface-scenes";
import { SurfacesPreview } from "@/components/dev/chat/surfaces-preview";
import { useComposerPreview } from "@/components/dev/chat/use-composer-preview";
import { EditingPreview } from "@/components/dev/editing-preview";
import { useFixtureAgents } from "@/components/dev/hooks/use-fixture-agents";
import { useFixtureAmbient } from "@/components/dev/hooks/use-fixture-ambient";
import { useFixtureCrossLinks } from "@/components/dev/hooks/use-fixture-cross-links";
import { useFixtureLargeWorkspace } from "@/components/dev/hooks/use-fixture-large-workspace";
import { useFixtureRuns } from "@/components/dev/hooks/use-fixture-runs";
import { useFixtureTyping } from "@/components/dev/hooks/use-fixture-typing";
import { DESIGN_USER } from "@/components/dev/preview-user";
import { railCount } from "@/components/shell/rail/rail-spaces";
import { chatRailAttention } from "@/tabs/bar/tab-indicator";

const FIXTURE_MAIL_UNREAD = 4;

export function ChatPreview({
  ambient = null,
  composer,
  dialog = null,
  dialogState = "idle",
  panes,
  run = null,
  scene,
  state,
  surface = null,
  view,
}: {
  readonly ambient?: AmbientScene | null;
  readonly composer: ComposerScene | null;
  readonly dialog?: DialogScene | null;
  readonly dialogState?: DialogState;
  readonly panes: ChatPanes;
  readonly run?: RunScene | null;
  readonly scene: ChatMessageScene | null;
  readonly state: ChatFixtureState;
  readonly surface?: SurfaceScene | null;
  readonly view: ChatView;
}) {
  useFixtureCrossLinks();
  const preview = useComposerPreview(
    composer,
    useFixtureLargeWorkspace(
      state,
      chatFixtureData(state, view),
      CHAT_FIXTURE_NOW
    ),
    view,
    CHAT_FIXTURE_NOW
  );
  const data = preview.data;
  useFixtureAgents(scene, data);
  const runActions = useFixtureRuns(run, data);
  useFixtureAmbient(ambient, data);
  useFixtureTyping(scene, data);
  const showToolbar = composer !== null || !BARE_STATES.has(state);
  return (
    <SavedPreview scene={scene} state={state}>
      <SurfacesPreview brokenImages={state === "image-error"} scene={surface}>
        <DirectoryBackendContext value={DIALOG_BACKENDS[dialogState]}>
          <RunActionsOverride value={runActions}>
            <ChatWriteContext value={preview.write}>
              <ChatScreen
                actions={PREVIEW_ACTIONS}
                data={data}
                messageUi={sceneUi(data, scene)}
                now={CHAT_FIXTURE_NOW}
                panes={panes}
                previewTabs={CHAT_FIXTURE_TABS}
                railUnread={{
                  chat: chatRailAttention(
                    data.sidebar.data === null ? [] : [data.sidebar.data]
                  ),
                  mail: railCount(FIXTURE_MAIL_UNREAD),
                }}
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
                  threadRoot={fixtureThreadRoot(data)?.id ?? null}
                />
              ) : null}
            </ChatWriteContext>
          </RunActionsOverride>
        </DirectoryBackendContext>
      </SurfacesPreview>
    </SavedPreview>
  );
}
