import { rejectionOf } from "@/chat/surfaces/surface-errors";
import {
  API_SURFACES_BACKEND,
  type SurfacesBackend,
} from "@/chat/surfaces/surfaces-backend";
import { type PendingEdit, sendEdit } from "@/components/shared/pending-edit";
import { fetchSharedTasks } from "@/components/shared/shared-api";

export interface ConsentAsk {
  readonly decline: () => void;
  readonly edit: PendingEdit;
}

const needsListsConsent = (error: unknown) =>
  rejectionOf(error)?.recovery === "reconnectSlack";

export const sharedSurfaces = (
  ask: (request: ConsentAsk) => void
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
    fetchTasks: (_conversationId, fileId, signal) =>
      fetchSharedTasks(fileId, signal),
    createTask: (_conversationId, fileId, create) =>
      consenting({ _tag: "Create", fileId, create }),
    updateTask: (_conversationId, fileId, itemId, update) =>
      consenting({ _tag: "Update", fileId, itemId, update }),
  };
};
