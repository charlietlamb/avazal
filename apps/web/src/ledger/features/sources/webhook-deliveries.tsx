import { useSuspenseQuery } from "@tanstack/react-query";
import type { Source } from "@/ledger/api/contract/source";
import { Button } from "@/ledger/components/controls/button";
import { StatusDot } from "@/ledger/components/status/status-dot";
import { DetailSection } from "@/ledger/features/sources/detail-section";
import { WebhookDelivery } from "@/ledger/features/sources/webhook-delivery";
import { deliveriesOptions } from "@/ledger/queries/source-queries";

export function WebhookDeliveries({ source }: { readonly source: Source }) {
  const { data } = useSuspenseQuery(deliveriesOptions(source.id));
  return (
    <DetailSection title="Deliveries">
      {data.items.map((delivery) => (
        <WebhookDelivery delivery={delivery} key={delivery.id} />
      ))}
      {source.retired && data.items.length === 0 ? (
        <div className="text-ink-body text-label/4.5">No deliveries</div>
      ) : null}
      {!source.retired && data.items.length === 0 ? (
        <div className="mt-1 flex h-8.5 shrink-0 items-center gap-2">
          <StatusDot status="waiting" />
          <div className="text-ink-body text-label/4.5">
            Waiting for the first delivery
          </div>
          <Button className="ml-auto rounded-md" variant="outline">
            Send test event
          </Button>
        </div>
      ) : null}
    </DetailSection>
  );
}
