import type { RouteDelivery } from "@avazal/schema/agents/runs/run";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { StatusDot } from "@/components/triggers/status-dot";
import type { RunEntry } from "@/triggers/trigger-runs";

const REPORTED_DATE = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
});

const latestChannelFailure = (entries: readonly RunEntry[]) => {
  let latest = 0;
  let failure: RouteDelivery | undefined;
  for (const { run } of entries) {
    const channels = run?.report?.deliveries.filter(
      ({ route }) => route === "Channel"
    );
    if (!channels?.length) {
      continue;
    }
    const reported = Math.max(...channels.map(({ at }) => at.getTime()));
    if (reported > latest) {
      latest = reported;
      failure = channels.find(({ ok }) => !ok);
    }
  }
  return failure;
};

export function PaneDeliveryFix({
  editable,
  entries,
  trigger,
}: {
  readonly editable: boolean;
  readonly entries: readonly RunEntry[];
  readonly trigger: Trigger;
}) {
  if (!trigger.routes.some(({ _tag }) => _tag === "Channel")) {
    return null;
  }
  const failure = latestChannelFailure(entries);
  if (failure === undefined) {
    return null;
  }
  return (
    <section
      className="inset-ring inset-ring-border mx-5 mt-5 flex shrink-0 flex-col gap-3 rounded-pane bg-panel px-4 py-3.5 dark:bg-raised"
      data-design="trigger-delivery-fix"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 leading-4">
        <h3 className="flex items-center gap-2 font-medium text-ink text-label">
          <StatusDot tone="undelivered" />
          Couldn’t deliver to a channel
        </h3>
        <time
          className="text-ink-faint text-xs"
          dateTime={failure.at.toISOString()}
        >
          {REPORTED_DATE.format(failure.at)}
        </time>
      </div>
      {failure.reason === null ? null : (
        <p className="text-ink-body text-label leading-5">{failure.reason}</p>
      )}
      {editable ? (
        <Link
          className={cn(
            buttonVariants({ size: "mail", variant: "ghost" }),
            "self-start px-3 text-ink-body text-xs"
          )}
          params={{ triggerId: trigger.id }}
          search={{ detailed: true }}
          to="/settings/triggers/$triggerId"
        >
          Post elsewhere
        </Link>
      ) : null}
    </section>
  );
}
