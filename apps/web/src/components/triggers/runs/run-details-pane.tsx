import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { useNow } from "@/agents/use-now";
import { CloseIcon } from "@/components/icons/app-icons";
import { PostElsewhere } from "@/components/triggers/post-elsewhere";
import { RunFix } from "@/components/triggers/run-fix";
import { RunChanges } from "@/components/triggers/runs/run-changes";
import { RunDm } from "@/components/triggers/runs/run-dm";
import { RunLink } from "@/components/triggers/runs/run-link";
import { StatusDot } from "@/components/triggers/status-dot";
import { TRIGGER_DETAIL_PLANE } from "@/components/triggers/trigger-plane-style";
import { messageTime } from "@/mail/mail-time";
import { agentLine, durationOf, type RunEntry } from "@/triggers/trigger-runs";
import { useTriggersBackend } from "@/triggers/triggers-backend";

export function RunDetailsPane({
  editable,
  entry,
  onClose,
  source,
  trigger,
}: {
  readonly editable: boolean;
  readonly entry: RunEntry;
  readonly onClose: () => void;
  readonly source: string;
  readonly trigger: Trigger | undefined;
}) {
  const now = useNow();
  const { features, runLink } = useTriggersBackend();
  const agent = features.has("agents") ? agentLine(entry) : null;
  const link = entry.run === null ? null : runLink(entry.run);
  const canPostElsewhere =
    editable &&
    trigger?.routes.some(({ _tag }) => _tag === "Channel") &&
    entry.run?.report?.deliveries.some(
      ({ ok, route }) => !ok && route === "Channel"
    );
  return (
    <SidePane
      aria-label="Run details"
      className={TRIGGER_DETAIL_PLANE}
      data-design="run-details"
    >
      <SidePane.Header className="border-border-subtle px-5" size="lg">
        <HeaderBar.Title className="flex-1">Run details</HeaderBar.Title>
        <IconButton
          aria-label="Close run details"
          onClick={onClose}
          size="md"
          variant="toolbar"
        >
          <CloseIcon />
        </IconButton>
      </SidePane.Header>
      <SidePane.Body className="gap-4 px-5 py-4.5">
        <div className="flex flex-col gap-1">
          <p className="flex items-center gap-2 text-ink-body text-xs">
            <StatusDot tone={entry.status} />
            {entry.label}
          </p>
          <h3 className="break-words font-semibold text-ink text-lead">
            {trigger?.name ?? "Deleted trigger"}
          </h3>
          <p className="break-words text-ink-muted text-xs">{source}</p>
          <p className="text-ink-muted text-xs tabular-nums">
            {messageTime(entry.at, now)}
            {entry.run === null ? null : ` · ${durationOf(entry, now)}`}
            {agent === null ? null : ` · ${agent.label}`}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          {entry.fix === null || entry.result !== entry.fix.cause ? (
            <p className="break-words text-ink-body text-label">
              {entry.result}
            </p>
          ) : null}
          <RunFix
            editable={editable}
            entry={entry}
            routes={trigger?.routes ?? []}
          />
          {canPostElsewhere && trigger ? (
            <PostElsewhere triggerId={trigger.id} />
          ) : null}
          {entry.dm === null ? null : <RunDm dm={entry.dm} />}
          {entry.changes.length > 0 ? (
            <RunChanges changes={entry.changes} editable={editable} />
          ) : null}
        </div>
        {link === null ? null : (
          <RunLink
            className={buttonVariants({
              className: "self-start",
              size: "mail-sm",
              variant: "line",
            })}
            destination={link}
          >
            {link.label}
          </RunLink>
        )}
      </SidePane.Body>
    </SidePane>
  );
}
