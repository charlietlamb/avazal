import type { SavedDownload } from "@avazal/schema/desktop/desktop";
import { toast } from "@avazal/ui/components/toast/show-toast";
import { useEffect } from "react";
import { desktop } from "@/lib/desktop/desktop";

const showSaved = ({ id, name }: SavedDownload) =>
  toast.success({
    action: {
      label: "Show in Finder",
      run: () => {
        desktop?.invoke("showDownload", id).catch(() => undefined);
      },
    },
    detail: "Saved to Downloads",
    id: `download:${id}`,
    title: name,
  });

const showDownload = (download: SavedDownload) =>
  download.completed
    ? showSaved(download)
    : toast.error({
        detail: download.name,
        id: `download:${download.id}`,
        title: "Download failed",
      });

export function useDownloadToasts() {
  useEffect(() => {
    const unsubscribe = desktop?.on("download", showDownload);
    return () => unsubscribe?.();
  }, []);
}
