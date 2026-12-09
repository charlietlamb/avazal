import type { RecordedTriggerChannel } from "@avazal/ledger/schema/trigger";
import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import { useQuery } from "@tanstack/react-query";
import { ledger } from "@/ledger/api/ledger";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import { viewChannelIdOf } from "@/triggers/ledger-channels";
import type { WhenOption } from "@/triggers/use-when-options";

const EMPTY: readonly WhenOption[] = [];

const toOptions = ({
  items,
}: {
  items: readonly (typeof RecordedTriggerChannel.Type)[];
}) => {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const { name } of items) {
    if (seen.has(name)) {
      duplicates.add(name);
    }
    seen.add(name);
  }
  return items.map(
    ({ id, name, workspace }): WhenOption => ({
      id: viewChannelIdOf(id),
      label: duplicates.has(name) ? `${name} · ${workspace}` : name || id,
    })
  );
};

export function useLedgerWhenChannels(
  scope: TriggerScope
): readonly WhenOption[] {
  const { data: session } = useQuery(sessionOptions());
  const operation =
    scope === "team"
      ? "triggers.organizationChannels"
      : "triggers.recordedChannels";
  const { data, isError } = useQuery({
    queryKey: [
      "ledger",
      "triggers",
      operation,
      session?.workspace.id,
      session?.person.id,
    ],
    queryFn: () => ledger(operation, {}),
    enabled: session !== undefined,
    select: toOptions,
  });
  return isError ? EMPTY : (data ?? EMPTY);
}
