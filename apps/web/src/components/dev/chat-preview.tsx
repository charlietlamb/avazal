import type { ChatView } from "@/chat/chat-view";
import { ChatScreen } from "@/components/chat/chat-screen";
import {
  CHAT_FIXTURE_NOW,
  CHAT_FIXTURE_TABS,
  type ChatFixtureState,
  chatFixtureData,
} from "@/components/dev/chat-fixtures";
import { ChatPreviewToolbar } from "@/components/dev/chat-preview-toolbar";
import { DESIGN_USER } from "@/components/dev/preview-user";

const TABS = {
  fallback: CHAT_FIXTURE_TABS,
  storageKey: "avazal:dev-chat-tabs",
} as const;

export function ChatPreview({
  state,
  view,
}: {
  readonly state: ChatFixtureState;
  readonly view: ChatView;
}) {
  return (
    <>
      <ChatScreen
        data={chatFixtureData(state, view)}
        now={CHAT_FIXTURE_NOW}
        tabs={TABS}
        user={DESIGN_USER}
        view={view}
        withFiles={false}
      />
      {state === "design" ? null : <ChatPreviewToolbar state={state} />}
    </>
  );
}
