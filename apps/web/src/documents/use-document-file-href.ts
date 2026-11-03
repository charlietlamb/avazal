import { ExternalId } from "@avazal/schema/chat-ids";
import { useCallback } from "react";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { useChatDirectory } from "@/components/chat/chat-context";
import type { DocumentFileHref } from "@/documents/document-html";

export function useDocumentFileHref(): DocumentFileHref {
  const backend = useSurfacesBackend();
  const { workspaceId } = useChatDirectory();
  return useCallback(
    (fileId, variant) =>
      workspaceId === null
        ? null
        : backend.fileHref(workspaceId, ExternalId.make(fileId), variant),
    [backend, workspaceId]
  );
}
