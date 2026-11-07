import { Button } from "@avazal/ui/components/buttons/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import {
  CloudArrowUpIcon,
  CloudCheckIcon,
  CloudSlashIcon,
  CloudWarningIcon,
  type Icon,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";

export type CanvasSyncState =
  | { readonly _tag: "Synced" }
  | { readonly _tag: "Syncing" }
  | { readonly _tag: "Offline" }
  | {
      readonly _tag: "Failed";
      readonly label: string;
      readonly action: string;
      readonly onAction: () => void;
    };

const LOOK: Record<
  CanvasSyncState["_tag"],
  { readonly icon: Icon; readonly tooltip: string }
> = {
  Synced: { icon: CloudCheckIcon, tooltip: "Synced with Slack · just now" },
  Syncing: { icon: CloudArrowUpIcon, tooltip: "Syncing with Slack" },
  Offline: {
    icon: CloudSlashIcon,
    tooltip: "Offline. Edits keep saving and sync when you reconnect.",
  },
  Failed: { icon: CloudWarningIcon, tooltip: "Couldn't sync with Slack" },
};

function Slot({ children, label }: { children: ReactNode; label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            aria-label={label}
            className="flex size-7 shrink-0 items-center justify-center text-icon [&_svg]:size-3.75"
            role="img"
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function CanvasSyncStatus({
  state,
}: {
  readonly state: CanvasSyncState;
}) {
  const { icon: StateIcon, tooltip } = LOOK[state._tag];
  return (
    <span
      aria-live="polite"
      className="flex shrink-0 items-center"
      data-sync-state={state._tag}
      role="status"
    >
      <Slot label={tooltip}>
        <StateIcon aria-hidden="true" />
      </Slot>
      {state._tag === "Offline" ? (
        <span className="ml-0.5 text-ink-muted text-xs">
          Offline · saved here
        </span>
      ) : null}
      {state._tag === "Failed" ? (
        <>
          <span className="ml-0.5 text-ink-muted text-xs">{state.label}</span>
          <Button
            className="ml-1.5 font-medium text-ink-secondary text-xs"
            onClick={state.onAction}
            size="compact-sm"
            variant="bare"
          >
            {state.action}
          </Button>
        </>
      ) : null}
    </span>
  );
}
