import { rejectionOf } from "@/chat/surfaces/surface-errors";
import {
  API_SURFACES_BACKEND,
  type SurfacesBackend,
} from "@/chat/surfaces/surfaces-backend";
import { type PendingEdit, sendEdit } from "@/components/shared/pending-edit";
import { canEdit, readOnlySource } from "@/components/shared/shared-access";
import {
  fetchSharedTasks,
  type SharedViewer,
} from "@/components/shared/shared-api";

export interface ConsentAsk {
  readonly decline: () => void;
  readonly edit: PendingEdit;
}

const needsListsConsent = (error: unknown) =>
  rejectionOf(error)?.recovery === "reconnectSlack";

export const sharedSurfaces = (
  ask: (request: ConsentAsk) => void,
  viewer: SharedViewer = { _tag: "Member" }
): SurfacesBackend => {
  const consenting = (edit: PendingEdit) =>
    sendEdit(edit).catch((error: unknown) =>
      needsListsConsent(error)
        ? new Promise<never>((_, reject) =>
            ask({ edit, decline: () => reject(error) })
          )
        : Promise.reject(error)
    );
  return {
    ...API_SURFACES_BACKEND,
    fetchTasks: async (_conversationId, fileId, signal) => {
      const source = await fetchSharedTasks(fileId, signal);
      return canEdit(viewer) ? source : readOnlySource(source);
    },
    createTask: (_conversationId, fileId, create) =>
      consenting({ _tag: "Create", fileId, create }),
    updateTask: (_conversationId, fileId, itemId, update) =>
      consenting({ _tag: "Update", fileId, itemId, update }),
  };
};
