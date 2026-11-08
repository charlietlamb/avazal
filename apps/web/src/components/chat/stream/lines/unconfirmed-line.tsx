import { useQuery } from "@tanstack/react-query";
import { deliveryQuery } from "@/chat/composer/outbox/delivery-query";
import type { OutboxEntry } from "@/chat/composer/outbox/outbox";
import { OutboxLine } from "@/components/chat/stream/outbox/outbox-line";

export function UnconfirmedLine({ entry }: { readonly entry: OutboxEntry }) {
  const check = useQuery(deliveryQuery(entry));
  if (check.fetchStatus === "paused") {
    return (
      <OutboxLine
        text="Waiting for connection to confirm delivery"
        tone="waiting"
      />
    );
  }
  const delayed =
    check.isError || check.dataUpdatedAt - entry.createdAt.getTime() > 60_000;
  return (
    <OutboxLine
      actions={
        delayed
          ? [
              {
                label: "Check status",
                busy: check.isFetching,
                onClick: () => {
                  check.refetch();
                },
              },
            ]
          : []
      }
      text={
        delayed
          ? "Delivery not confirmed. We’ll keep checking."
          : "Confirming delivery…"
      }
      tone="syncing"
    />
  );
}
