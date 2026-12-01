import type { ObjectRef } from "@avazal/schema/refs/object-ref";
import { type ViewableId, viewableRef } from "@avazal/schema/refs/viewable";
import type { ReactNode } from "react";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import type { CopyItem } from "@/viewables/share/copy-menu";
import { useResolvedViewable } from "@/viewables/use-resolved-viewable";
import { ViewableActions } from "@/viewables/viewable-actions";
import { ViewableActionsPlaceholder } from "@/viewables/viewable-actions-placeholder";

interface TabActionsProps {
  readonly copies?: readonly CopyItem[];
  readonly fallback?: ReactNode;
  readonly id: ViewableId;
  readonly menu?: ReactNode;
}

function ResolvedTabActions({
  copies,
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
  const { pending, viewable } = useResolvedViewable(workspace, id, objectRef);
  if (pending) {
    return <ViewableActionsPlaceholder />;
  }
  return viewable === null ? (
    fallback
  ) : (
    <ViewableActions
      copies={copies}
      menu={menu}
      viewable={viewable}
      workspaceName={workspaceName}
    />
  );
}

export function ViewableTabActions({
  copies,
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
      copies={copies}
      fallback={fallback}
      id={id}
      menu={menu}
      objectRef={objectRef}
      workspace={workspaceId}
      workspaceName={workspaceName}
    />
  );
}
