import { transferNotices } from "@avazal/schema/agents/transfer-notice";
import { useQuery } from "@tanstack/react-query";
import { NOTICE_POLL, useDeliverNotices } from "@/notices/use-deliver-notices";
import { agentIdentitiesQuery } from "@/settings/api/settings-queries";

export function useTransferNotices(userId: string | null) {
  const notices = useQuery({
    ...agentIdentitiesQuery,
    enabled: userId !== null,
    refetchInterval: NOTICE_POLL,
    select: (identities) => transferNotices(identities, userId ?? ""),
  }).data;
  useDeliverNotices(notices);
}
