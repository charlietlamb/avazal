import type { ConnectionAccessKind } from "@avazal/schema/agents/connections/access";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import { routeCopy } from "@avazal/schema/agents/connections/route-copy";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { cn } from "@avazal/ui/lib/utils";
import { AgentMark } from "@/components/agents/agent-mark";
import { RouteSlot } from "@/components/settings/agents/connect/route-slot";

const VARIANTS = {
  nested: { row: "h-8.5 pl-8", title: "text-ink-body" },
  named: { row: "h-9", title: "text-ink-faint" },
} as const;

export function RouteRow({
  access,
  connection,
  harness,
  onBroken,
  onConnect,
  variant,
}: {
  readonly access: ConnectionAccessKind;
  readonly connection: Connection | undefined;
  readonly harness: HarnessId;
  readonly onBroken: (connection: Connection) => void;
  readonly onConnect: () => void;
  readonly variant: keyof typeof VARIANTS;
}) {
  const copy = routeCopy(harness, access);
  return (
    <div
      className={cn(
        "group/route flex shrink-0 items-center gap-2 rounded-md pr-2 pl-2 focus-within:bg-menu-selected hover:bg-menu-selected",
        VARIANTS[variant].row
      )}
      data-route={`${harness}.${access}`}
    >
      {variant === "named" ? (
        <>
          <AgentMark harness={harness} />
          <span className="w-14 shrink-0 truncate font-semibold text-ink text-label">
            {HARNESS_INFO[harness].name}
          </span>
        </>
      ) : null}
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-label",
          VARIANTS[variant].title
        )}
      >
        {copy.title}
      </span>
      <span className="flex w-24 shrink-0 justify-end">
        <RouteSlot
          connection={connection}
          copy={copy}
          onBroken={onBroken}
          onConnect={onConnect}
        />
      </span>
    </div>
  );
}
