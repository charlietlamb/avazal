import type { Conversation } from "@avazal/schema/chat/chat";
import type { ObjectRef } from "@avazal/schema/refs/object-ref";
import { viewablePath, viewableRef } from "@avazal/schema/refs/viewable";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import { cn } from "@avazal/ui/lib/utils";
import { LockSimpleIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { InConversation } from "@/components/chat/conversation/in-conversation";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { refQuery } from "@/objects/ref-queries";
import { AgentSource } from "@/viewables/artifacts/agent-source";
import { ViewableFrame } from "@/viewables/viewable-frame";
import { ViewableScope } from "@/viewables/viewable-scope";
import { type Viewable, viewableOf } from "@/viewables/viewables";

function ViewableUnavailable() {
  return (
    <div
      className="flex min-h-0 flex-1 items-center justify-center bg-panel px-10 pb-11"
      data-viewable="unavailable"
    >
      <EmptyState variant="pane">
        <EmptyState.Icon>
          <LockSimpleIcon />
        </EmptyState.Icon>
        <EmptyState.Title>You don’t have access to this</EmptyState.Title>
        <EmptyState.Description>
          Only members of its workspace can open this link, or it no longer
          exists.
        </EmptyState.Description>
      </EmptyState>
    </div>
  );
}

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
  objectRef,
  path,
  workspace,
}: {
  readonly objectRef: ObjectRef;
  readonly path: string;
  readonly workspace: string;
}) {
  const query = useQuery(refQuery(path, objectRef));
  if (query.isPending) {
    return null;
  }
  const viewable = query.data ? viewableOf(query.data) : null;
  if (viewable === null || viewable.workspaceId !== workspace) {
    return <ViewableUnavailable />;
  }
  return <ViewableContent viewable={viewable} />;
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
        <ViewableUnavailable />
      ) : (
        <ResolvedViewable
          key={id}
          objectRef={objectRef}
          path={viewablePath(workspace, id)}
          workspace={workspace}
        />
      )}
    </div>
  );
}
