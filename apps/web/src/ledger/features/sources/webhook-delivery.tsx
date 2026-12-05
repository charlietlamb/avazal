import type {
  Delivery,
  DeliveryStatus,
  SourceStatus,
} from "@/ledger/api/contract/source";
import { StatusDot } from "@/ledger/components/status/status-dot";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { clockTime } from "@/ledger/lib/format-time";

const DELIVERY_DOT: Readonly<Record<DeliveryStatus, SourceStatus>> = {
  accepted: "live",
  rejected: "disconnected",
  duplicate: "waiting",
};

const DELIVERY_LABEL: Readonly<Record<DeliveryStatus, string>> = {
  accepted: "Accepted",
  rejected: "Rejected",
  duplicate: "Duplicate",
};

export function WebhookDelivery({ delivery }: { readonly delivery: Delivery }) {
  return (
    <div className="flex h-8.5 shrink-0 items-center gap-2">
      <StatusDot status={DELIVERY_DOT[delivery.status]} />
      <div className="text-ink-body text-label/4.5">
        {DELIVERY_LABEL[delivery.status]}
      </div>
      {delivery.error ? (
        <TruncatedText className="text-ink-muted text-label/4.5">
          {delivery.error}
        </TruncatedText>
      ) : null}
      <div className="ml-auto font-mono text-ink-faint text-xs/4">
        {clockTime(delivery.receivedAt)}
      </div>
    </div>
  );
}
