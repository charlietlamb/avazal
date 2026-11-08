import type {
  SlackImportStatus,
  SlackImportStatuses,
} from "@avazal/schema/desktop/desktop";
import { useEffect, useState } from "react";
import { desktop } from "@/lib/desktop/desktop";

const NONE: SlackImportStatuses = [];

export function useSlackSession(workspaceId: string): SlackImportStatus | null {
  const [statuses, setStatuses] = useState<SlackImportStatuses>(NONE);
  useEffect(() => {
    if (desktop === null) {
      return;
    }
    const stop = desktop.on("slackImport", setStatuses);
    desktop.invoke("requestSlackImport", null).catch(() => undefined);
    return stop;
  }, []);
  return (
    statuses.find((entry) => entry.workspaceId === workspaceId)?.status ?? null
  );
}
