import type { HealthItem } from "@avazal/schema/deliverability";
import { HealthFixCard } from "@/components/settings/sending-health/health-fix";
import { HealthStatePill } from "@/components/settings/sending-health/health-state-pill";

export function HealthItemRow({ item }: { readonly item: HealthItem }) {
  return (
    <div className="flex flex-col gap-3 px-4 py-3.5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-medium text-[13px] text-ink leading-5">
            {item.title}
          </span>
          <span className="text-ink-muted text-xs leading-4">
            {item.detail}
          </span>
        </div>
        <HealthStatePill state={item.state} />
      </div>
      {item.evidence && item.state !== "not_applicable" ? (
        <code className="whitespace-pre-wrap break-all font-mono text-[11px] text-ink-faint leading-4">
          {item.evidence}
        </code>
      ) : null}
      {item.fix && item.state !== "good" ? (
        <HealthFixCard fix={item.fix} />
      ) : null}
    </div>
  );
}
