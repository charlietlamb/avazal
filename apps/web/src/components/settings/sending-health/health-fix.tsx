import type { HealthFix } from "@avazal/schema/mail/sending/deliverability";
import { RecordStrip } from "@/components/settings/sending-health/record-strip";

export function HealthFixBody({ fix }: { readonly fix: HealthFix }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="max-w-130 text-ink-muted text-xs leading-4">
        {fix.summary}
      </p>
      {fix.record ? <RecordStrip record={fix.record} /> : null}
    </div>
  );
}
