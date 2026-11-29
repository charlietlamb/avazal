import type { ObjectRef } from "@avazal/schema/refs/object-ref";
import { viewablePath, viewableRef } from "@avazal/schema/refs/viewable";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import { cn } from "@avazal/ui/lib/utils";
import { LockSimpleIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { refQuery } from "@/objects/ref-queries";
import { ViewableFrame } from "@/viewables/viewable-frame";
import { ViewableScope } from "@/viewables/viewable-scope";
import { viewableOf } from "@/viewables/viewables";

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
  return (
    <ViewableScope viewable={viewable}>
      {(conversation) => (
        <ViewableFrame conversation={conversation} viewable={viewable}>
          {viewable.body(conversation)}
        </ViewableFrame>
      )}
    </ViewableScope>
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
