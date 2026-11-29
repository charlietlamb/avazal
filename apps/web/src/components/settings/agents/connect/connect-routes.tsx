import {
  accessKindOf,
  type ConnectionAccessKind,
} from "@avazal/schema/agents/connections/access";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { CONNECTABLE, routesOf } from "@avazal/schema/agents/runs/routes";
import { useQuery } from "@tanstack/react-query";
import { Array as Arr } from "effect";
import { credentialsQuery } from "@/agents/agents-queries";
import { AgentMark } from "@/components/agents/agent-mark";
import { ConnectHeader } from "@/components/settings/agents/connect/connect-header";
import { RouteRow } from "@/components/settings/agents/connect/route-row";

const [SINGLE, GROUPED] = Arr.partition(
  CONNECTABLE,
  (harness) => routesOf(harness).length > 1
);

const connectionOf = (
  list: readonly Connection[],
  harness: HarnessId,
  access: ConnectionAccessKind
) => {
  const matching = list.filter(
    (connection) =>
      connection.harness === harness &&
      accessKindOf(connection.access) === access
  );
  return matching.find(({ mine }) => mine) ?? matching[0];
};

export function ConnectRoutes({
  onBroken,
  onConnect,
}: {
  readonly onBroken: (connection: Connection) => void;
  readonly onConnect: (
    harness: HarnessId,
    access: ConnectionAccessKind
  ) => void;
}) {
  const list = useQuery(credentialsQuery()).data ?? [];
  const row = (
    harness: HarnessId,
    access: ConnectionAccessKind,
    variant: "nested" | "named"
  ) => (
    <RouteRow
      access={access}
      connection={connectionOf(list, harness, access)}
      harness={harness}
      key={`${harness}.${access}`}
      onBroken={onBroken}
      onConnect={() => onConnect(harness, access)}
      variant={variant}
    />
  );
  return (
    <>
      <ConnectHeader harness={null} title="Connect an agent" />
      <div className="-mx-2 flex flex-col gap-1.5">
        {GROUPED.map((harness) => (
          <section aria-label={HARNESS_INFO[harness].name} key={harness}>
            <h3 className="flex h-8 items-center gap-2 px-2 font-semibold text-ink text-label">
              <AgentMark harness={harness} />
              {HARNESS_INFO[harness].name}
            </h3>
            {routesOf(harness).map((access) => row(harness, access, "nested"))}
          </section>
        ))}
        <div className="flex flex-col border-border-subtle border-t pt-1">
          {SINGLE.flatMap((harness) =>
            routesOf(harness).map((access) => row(harness, access, "named"))
          )}
        </div>
      </div>
    </>
  );
}
