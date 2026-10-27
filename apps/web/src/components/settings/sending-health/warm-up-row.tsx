import type { RampProgress } from "@avazal/schema/deliverability";
import { List } from "@avazal/ui/components/list";
import { now } from "@avazal/ui/lib/now";
import { SettingsLane } from "@/components/settings/settings-lane";
import { rampShare, rampSummary } from "@/settings/health-view";

export function WarmUpRow({ ramp }: { readonly ramp: RampProgress }) {
  return (
    <List.Row>
      <List.Content>
        <List.Title>{ramp.mailbox}</List.Title>
        <List.Description>
          {rampSummary(ramp, new Date(now()))}
        </List.Description>
      </List.Content>
      <SettingsLane kind="control">
        <div className="flex w-full flex-col gap-2 self-center sm:w-62">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-ink-muted text-xs leading-4">
              New contacts today
            </span>
            <span className="flex items-baseline gap-1 tabular-nums">
              <span className="font-medium text-ink text-label leading-4">
                {ramp.sentToday}
              </span>
              <span className="text-ink-muted text-xs leading-4">
                of {ramp.limitToday}
              </span>
            </span>
          </div>
          <div
            aria-hidden="true"
            className="h-1 overflow-clip rounded-2xs bg-selected"
          >
            <div
              className="skeleton:skeleton-block h-full origin-left rounded-2xs bg-ink-secondary"
              style={{ transform: `scaleX(${rampShare(ramp)})` }}
            />
          </div>
        </div>
      </SettingsLane>
    </List.Row>
  );
}
