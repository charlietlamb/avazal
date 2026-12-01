import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Schema } from "effect";
import { useEffect } from "react";
import { chatKeys } from "@/chat/data/chat-keys";
import { workspacesQuery } from "@/chat/data/chat-queries";
import { chatNotifier, requestDesktopNotices } from "@/chat/notify";
import { useSavedBackend } from "@/chat/saved/saved-backend";
import { desktop } from "@/lib/desktop/desktop";
import { storedSchema } from "@/lib/storage/stored-schema";
import { showNoticePermission } from "@/notices/notice-permission-toast";

const askedStore = storedSchema(
  "avazal:notice-permission-asked",
  Schema.Boolean,
  false
);

export function useNoticePermissionPrompt(signedIn: boolean) {
  const queryClient = useQueryClient();
  const backend = useSavedBackend();
  const connected = useQuery({
    ...workspacesQuery,
    enabled: signedIn && desktop === null,
    select: (workspaces) => workspaces.length > 0,
  });
  const ask =
    connected.data === true && chatNotifier().permission() === "default";

  useEffect(() => {
    if (!ask || askedStore.read()) {
      return;
    }
    askedStore.write(true);
    showNoticePermission(() => {
      requestDesktopNotices(() => {
        backend
          .setPreferences({ desktopNotifications: true })
          .then((saved) =>
            queryClient.setQueryData(chatKeys.preferences, saved)
          )
          .catch(() => undefined);
      }).catch(() => undefined);
    });
  }, [ask, backend, queryClient]);
}
