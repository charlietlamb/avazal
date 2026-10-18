import type { KeyFact } from "@avazal/schema/mail";

export function KeyFactsTable({
  facts,
}: {
  readonly facts: readonly KeyFact[];
}) {
  return (
    <dl className="flex flex-col border-border border-y">
      {facts.map((fact) => (
        <div
          className="flex h-10 shrink-0 items-center border-border-subtle border-b text-[13px] leading-4 last:border-b-0"
          key={fact.label}
        >
          <dt className="w-[140px] shrink-0 text-ink-faint">{fact.label}</dt>
          <dd className="text-ink">{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}
