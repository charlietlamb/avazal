import type { EventView } from "@/ledger/api/contract/event";

export function EventPayload({ event }: { readonly event: EventView }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-medium text-ink-muted text-label/4.5">Payload</h3>
      <pre className="overflow-x-auto rounded-md bg-alpha-4 px-4 py-3.5 font-mono text-code-plain text-xs/5 shadow-[inset_0_0_0_0.5px_var(--color-border)]">
        {JSON.stringify(event, null, 2)}
      </pre>
    </section>
  );
}
