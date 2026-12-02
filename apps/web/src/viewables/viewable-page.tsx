import type { Conversation } from "@avazal/schema/chat/chat";
import type { ObjectRef } from "@avazal/schema/refs/object-ref";
import { viewableRef } from "@avazal/schema/refs/viewable";
import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { InConversation } from "@/components/chat/conversation/in-conversation";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { PanePlane } from "@/components/shell/pane-plane";
import { AgentSource } from "@/viewables/artifacts/agent-source";
import { useResolvedViewable } from "@/viewables/use-resolved-viewable";
import { ViewableNoAccess } from "@/viewables/viewable-access";
import { ViewableFrame } from "@/viewables/viewable-frame";
import { ViewableLoading } from "@/viewables/viewable-loading";
import { ViewableScope } from "@/viewables/viewable-scope";
import type { Viewable } from "@/viewables/viewables";

function ChatViewable({
  conversation,
  render,
  viewable,
}: {
  readonly conversation: Conversation;
  readonly render: (conversation: Conversation) => ReactNode;
  readonly viewable: Viewable;
}) {
  const { workspaceName } = useChatDirectory();
  return (
    <ViewableFrame
      source={<InConversation conversation={conversation} />}
      viewable={viewable}
      workspaceName={workspaceName}
    >
      {render(conversation)}
    </ViewableFrame>
  );
}

function ViewableContent({ viewable }: { readonly viewable: Viewable }) {
  const { body, summary } = viewable;
  if (body.conversationId !== null) {
    return (
      <ViewableScope
        conversationId={body.conversationId}
        workspaceId={body.workspaceId}
      >
        {(conversation) => (
          <ChatViewable
            conversation={conversation}
            render={body.render}
            viewable={viewable}
          />
        )}
      </ViewableScope>
    );
  }
  const artifact = summary._tag === "Artifact" ? summary : null;
  return (
    <ViewableFrame
      source={artifact === null ? null : <AgentSource summary={artifact} />}
      viewable={viewable}
      workspaceName={artifact?.workspaceName ?? null}
    >
      {body.render()}
    </ViewableFrame>
  );
}

function ResolvedViewable({
  id,
  objectRef,
  workspace,
}: {
  readonly id: string;
  readonly objectRef: ObjectRef;
  readonly workspace: string;
}) {
  const { pending, viewable } = useResolvedViewable(workspace, id, objectRef);
  if (!pending && viewable === null) {
    return <ViewableNoAccess id={id} />;
  }
  return (
    <ViewablePlane>
      {viewable === null ? (
        <ViewableLoading />
      ) : (
        <ViewableContent viewable={viewable} />
      )}
    </ViewablePlane>
  );
}

/* Paper H1 · A: an object's own page sits 8px in from the window, like every other pane. */
function ViewablePlane({ children }: { readonly children: ReactNode }) {
  const { inPane } = usePaneScope();
  return inPane ? (
    children
  ) : (
    <PanePlane design="viewable-page">{children}</PanePlane>
  );
}

/* One object's own page: the split pane shows it beside the chat, a new tab full width. */
export function ViewablePage({
  id,
  workspace,
}: {
  readonly id: string;
  readonly workspace: string;
}) {
  const objectRef = viewableRef(id);
  const { inPane } = usePaneScope();
  return (
    <div
      className={cn(
        "flex min-h-0 w-full min-w-0 flex-1 flex-col",
        inPane ? "h-full" : "h-dvh"
      )}
    >
      {objectRef === null ? (
        <ViewableNoAccess id={id} />
      ) : (
        <ResolvedViewable
          id={id}
          key={id}
          objectRef={objectRef}
          workspace={workspace}
        />
      )}
    </div>
  );
}
