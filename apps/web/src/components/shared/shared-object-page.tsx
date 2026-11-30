import { PanelToaster } from "@avazal/ui/components/toast/sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DirectoryBackendContext } from "@/chat/directory/directory-backend";
import { SurfacesBackendContext } from "@/chat/surfaces/surfaces-backend";
import { ChatDirectoryContext } from "@/components/chat/shell/chat-context";
import type { ListObject } from "@/components/shared/shared-api";
import { SharedConsentDialog } from "@/components/shared/shared-consent-dialog";
import {
  sharedConversation,
  sharedDirectory,
  sharedDirectoryBackend,
} from "@/components/shared/shared-directory";
import { SharedFrame } from "@/components/shared/shared-frame";
import { SharedItemPage } from "@/components/shared/shared-item-page";
import {
  type ConsentAsk,
  sharedSurfaces,
} from "@/components/shared/shared-surfaces";
import { useHeldEdit } from "@/components/shared/use-held-edit";
import { useSharedStream } from "@/components/shared/use-shared-stream";
import { TasksTab } from "@/components/tasks/tasks-tab";
import { tasksKey } from "@/tasks/api/tasks-queries";

export function SharedObjectPage({
  id,
  object,
}: {
  readonly id: string;
  readonly object: ListObject;
}) {
  const queryClient = useQueryClient();
  const [ask, setAsk] = useState<ConsentAsk | null>(null);
  const source = {
    conversationId: object.conversationId,
    fileId: object.fileId,
    workspaceId: object.workspaceId,
  };
  const viewers = useSharedStream(id, tasksKey(source));
  useHeldEdit(source);
  const [shared] = useState(() => {
    const surfaces = sharedSurfaces(setAsk, object.viewer);
    return {
      conversation: sharedConversation(object),
      directory: sharedDirectory(object, new Date()),
      directoryBackend: sharedDirectoryBackend(queryClient, surfaces, object),
      surfaces,
    };
  });
  return (
    <ChatDirectoryContext value={shared.directory}>
      <DirectoryBackendContext value={shared.directoryBackend}>
        <SurfacesBackendContext value={shared.surfaces}>
          <SharedFrame
            conversation={shared.conversation}
            id={id}
            object={object}
            viewers={viewers}
          >
            {object._tag === "List" ? (
              <TasksTab
                conversation={shared.conversation}
                fileId={object.fileId}
              />
            ) : (
              <SharedItemPage
                conversation={shared.conversation}
                item={object}
              />
            )}
          </SharedFrame>
          <SharedConsentDialog ask={ask} onClose={() => setAsk(null)} />
          <PanelToaster />
        </SurfacesBackendContext>
      </DirectoryBackendContext>
    </ChatDirectoryContext>
  );
}
