import { pauseNotices } from "@avazal/schema/ambient/triggers/pause-notice";
import { useQuery } from "@tanstack/react-query";
import { NOTICE_POLL, useDeliverNotices } from "@/notices/use-deliver-notices";
import { triggersQuery } from "@/triggers/triggers-queries";

export function usePauseNotices(userId: string | null) {
  const notices = useQuery({
    ...triggersQuery(),
    enabled: userId !== null,
    refetchInterval: NOTICE_POLL,
    select: (triggers) => pauseNotices(triggers, userId ?? ""),
  }).data;
  useDeliverNotices(notices);
}
