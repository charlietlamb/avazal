import type { Conversation } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { SidePane } from "@avazal/ui/components/side-pane";
import type { ChatData } from "@/chat/chat-data";
import type { ChatView } from "@/chat/chat-view";
import type { CrossLink } from "@/chat/cross-link";
import { ChatMain } from "@/components/chat/chat-main";
import { ConnectCard } from "@/components/chat/connect-card";
import { ConnectingScreen } from "@/components/chat/connecting-screen";
import { LinkedPane } from "@/components/chat/linked-pane";
import { ProfilePane } from "@/components/chat/profile/profile-pane";
import { InlineError } from "@/components/errors/inline-error";

export function ChatPanelBody({
  conversation,
  data,
  linked,
  profile,
  view,
}: {
  readonly conversation: Conversation | null;
  readonly data: ChatData;
  readonly linked: CrossLink | null;
  readonly profile: ExternalId | null;
  readonly view: ChatView;
}) {
  const unconnected = data.connection.data === null && !data.connection.loading;
  const failure = unconnected ? data.workspacesFailure : null;
  if (failure) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center p-6">
        <InlineError
          error={failure.error}
          onRetry={failure.retry}
          subject="your workspaces"
        >
          Your mail and calendar still work.
        </InlineError>
      </div>
    );
  }
  if (unconnected && data.linking) {
    return <ConnectingScreen />;
  }
  if (unconnected && data.connectable !== null) {
    return <ConnectCard />;
  }
  return (
    <SidePane.Layout
      pane={
        profile === null ? (
          linked && <LinkedPane link={linked} />
        ) : (
          <ProfilePane memberId={profile} />
        )
      }
    >
      <ChatMain conversation={conversation} data={data} view={view} />
    </SidePane.Layout>
  );
}
