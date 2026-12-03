import type { SavedDownload } from "@avazal/schema/desktop/desktop";
import { CheckIcon } from "@avazal/ui/components/icons/menu-icons";
import { Toast } from "@avazal/ui/components/toast/toast";
import {
  dismissThen,
  panelToasts,
} from "@avazal/ui/lib/notifications/panel-toasts";
import { useEffect } from "react";
import { showChatFailure } from "@/components/chat/feedback/chat-toasts";
import { desktop } from "@/lib/desktop/desktop";

const SAVED_TOAST_MS = 5000;

const showSaved = ({ id, name }: SavedDownload) =>
  panelToasts.show(
    {
      id: `download:${id}`,
      undo: null,
      render: () => (
        <Toast.Body>
          <Toast.Icon render={<CheckIcon />} tone="muted" />
          <Toast.Lines detail="Saved to Downloads" title={name} />
          <Toast.Action
            onClick={dismissThen(`download:${id}`, () => {
              desktop?.invoke("showDownload", id).catch(() => undefined);
            })}
          >
            Show in Finder
          </Toast.Action>
        </Toast.Body>
      ),
    },
    SAVED_TOAST_MS
  );

const showDownload = (download: SavedDownload) =>
  download.completed
    ? showSaved(download)
    : showChatFailure(
        `download:${download.id}`,
        "Download failed",
        download.name
      );

export function useDownloadToasts() {
  useEffect(() => {
    const unsubscribe = desktop?.on("download", showDownload);
    return () => unsubscribe?.();
  }, []);
}
