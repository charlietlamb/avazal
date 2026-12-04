import { useSuspenseQuery } from "@tanstack/react-query";
import { Button } from "@/components/controls/button";
import { StatusDot } from "@/components/status/status-dot";
import { DetailSection } from "@/features/sources/detail-section";
import { WebhookDelivery } from "@/features/sources/webhook-delivery";
import { deliveriesOptions } from "@/queries/source-queries";

export function WebhookDeliveries({ sourceId }: { readonly sourceId: string }) {
  const { data } = useSuspenseQuery(deliveriesOptions(sourceId));
  return (
    <DetailSection title="Deliveries">
      {data.items.map((delivery) => (
        <WebhookDelivery delivery={delivery} key={delivery.id} />
      ))}
      {data.items.length === 0 ? (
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
