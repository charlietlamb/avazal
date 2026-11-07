import { now } from "@avazal/ui/lib/time/now";
import { useQuery } from "@tanstack/react-query";
import { useStoredValue } from "@/lib/storage/use-stored-value";
import type { RejectionNotice } from "@/mail/data/mailbox-status";
import {
  lastRejectedAt,
  parseAcknowledged,
} from "@/mail/sending/rejection-notice";
import { sendingHealthQuery } from "@/settings/api/settings-queries";

const ACKNOWLEDGED_KEY = "avazal:rejections-seen";

export function useRejectionNotice() {
  const health = useQuery(sendingHealthQuery);
  const { value, store } = useStoredValue(ACKNOWLEDGED_KEY, null);
  const notice: RejectionNotice = {
    lastRejectedAt: lastRejectedAt(health.data ?? []),
    acknowledgedAt: parseAcknowledged(value),
    now: new Date(now()),
  };
  return {
    notice,
    acknowledge: () => store(new Date(now()).toISOString()),
  };
}
