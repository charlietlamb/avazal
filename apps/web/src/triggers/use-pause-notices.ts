import { pauseNotices } from "@avazal/schema/ambient/triggers/pause-notice";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { deliverNotice } from "@/notices/deliver-notice";
import { opener } from "@/notices/use-notices";
import { triggersQuery } from "@/triggers/triggers-queries";

const PAUSE_POLL = 60_000;

export function usePauseNotices(userId: string | null) {
  const router = useRouter();
  const triggers = useQuery({
    ...triggersQuery(),
    enabled: userId !== null,
    refetchInterval: PAUSE_POLL,
  }).data;
  useEffect(() => {
    if (triggers === undefined || userId === null) {
      return;
    }
    for (const notice of pauseNotices(triggers, userId)) {
      deliverNotice(notice, opener(router, notice));
    }
  }, [router, triggers, userId]);
}
