import type { EventView } from "@/ledger/api/contract/event";
import type { SourceSummary } from "@/ledger/api/contract/source";
import { eventFields, splitColumns } from "@/ledger/features/log/event-fields";
import { LogEventActions } from "@/ledger/features/log/log-event-actions";
import { LogField } from "@/ledger/features/log/log-field";

const LABEL_WIDTHS = ["w-21", "w-18"] as const;

export function LogEventDetails({
  event,
  source,
}: {
  readonly event: EventView;
  readonly source: SourceSummary;
}) {
  const columns = splitColumns(eventFields(event));
  return (
    <div className="flex flex-col pt-0.5 pr-2 pb-3.5 pl-22 max-sm:pl-20">
      <div className="flex gap-12 max-sm:flex-col max-sm:gap-0">
        {columns.map((fields, index) => (
          <div className="flex flex-col" key={fields[0]?.label ?? index}>
            {fields.map((field) => (
              <LogField
                field={field}
                key={field.label}
                labelClassName={LABEL_WIDTHS[index] ?? "w-18"}
              />
            ))}
          </div>
        ))}
      </div>
      <LogEventActions event={event} source={source} />
    </div>
  );
}
