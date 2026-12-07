import { useQuery } from "@tanstack/react-query";
import type { Provider } from "@/ledger/features/onboarding/providers";
import {
  isConnected,
  type Relay,
} from "@/ledger/features/onboarding/relay-store";
import { holdsConnection } from "@/ledger/features/sources/connection-state";
import { sourcesOptions } from "@/ledger/queries/source-queries";

export type RelayTargets = Partial<Record<Provider, string>>;

export function useRelayTargets(relay: Relay): RelayTargets {
  const { data } = useQuery(sourcesOptions());
  const fallback = (kind: Provider) =>
    data?.items.find(
      (source) => source.kind === kind && holdsConnection(source)
    )?.id;
  return Object.fromEntries(
    relay.steps
      .filter((step) => isConnected(step.outcome))
      .map((step) => [step.kind, step.id ?? fallback(step.kind)])
      .filter(([, id]) => id !== undefined)
  );
}
