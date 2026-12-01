import type { ObjectRef } from "@avazal/schema/refs/object-ref";
import { viewablePath } from "@avazal/schema/refs/viewable";
import { useQuery } from "@tanstack/react-query";
import { refQuery } from "@/objects/ref-queries";
import { viewableOf } from "@/viewables/viewables";

export function useResolvedViewable(
  workspace: string,
  id: string,
  objectRef: ObjectRef
) {
  const query = useQuery(refQuery(viewablePath(workspace, id), objectRef));
  const viewable = query.data ? viewableOf(query.data) : null;
  return {
    pending: query.isPending,
    viewable: viewable?.workspaceId === workspace ? viewable : null,
  };
}
