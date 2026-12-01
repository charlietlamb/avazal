import type { ObjectRef } from "@avazal/schema/refs/object-ref";
import { type ViewableId, viewableRef } from "@avazal/schema/refs/viewable";
import type { ReactNode } from "react";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useResolvedViewable } from "@/viewables/use-resolved-viewable";
import { ViewableActions } from "@/viewables/viewable-actions";

interface TabActionsProps {
  readonly fallback?: ReactNode;
  readonly id: ViewableId;
  readonly menu?: ReactNode;
}

function ResolvedTabActions({
  fallback,
  id,
  menu,
  objectRef,
  workspace,
  workspaceName,
}: TabActionsProps & {
  readonly objectRef: ObjectRef;
  readonly workspace: string;
  readonly workspaceName: string | null;
}) {
  const { viewable } = useResolvedViewable(workspace, id, objectRef);
  return viewable === null ? (
    fallback
  ) : (
    <ViewableActions
      menu={menu}
      viewable={viewable}
      workspaceName={workspaceName}
    />
  );
}

export function ViewableTabActions({
  fallback = null,
  id,
  menu,
}: TabActionsProps) {
  const { workspaceId, workspaceName } = useChatDirectory();
  const objectRef = viewableRef(id);
  if (workspaceId === null || objectRef === null) {
    return fallback;
  }
  return (
    <ResolvedTabActions
      fallback={fallback}
      id={id}
      menu={menu}
      objectRef={objectRef}
      workspace={workspaceId}
      workspaceName={workspaceName}
    />
  );
}
