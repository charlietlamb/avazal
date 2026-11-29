import { HARNESS_INFO, type HarnessInfo } from "../runs/catalog";
import type { HarnessId } from "../runs/harness";
import type { ConnectionAccessKind } from "./access";
import { PROVIDERS, type ProviderInfo } from "./providers";

export interface RouteCopy {
  readonly action: string;
  readonly broken: string;
  readonly heading: string;
  readonly reconnect: string;
  readonly short: string;
  readonly title: string;
}

export const ROUTE_COPY: Readonly<
  Record<
    ConnectionAccessKind,
    (harness: HarnessInfo, provider: ProviderInfo) => RouteCopy
  >
> = {
  device: (harness) => ({
    title: `Use your ${harness.plan ?? harness.name} plan on this Mac`,
    heading: `Connect your ${harness.plan ?? harness.name} plan`,
    action: "Connect",
    reconnect: "Reconnect",
    short: "your plan",
    broken: "Signed out",
  }),
  routine: (harness) => ({
    title: "Connect a routine",
    heading: `Connect a ${harness.name} routine`,
    action: "Paste",
    reconnect: "Reconnect",
    short: "routine",
    broken: "Token rejected",
  }),
  oauth: (harness) => ({
    title: "Connect with OAuth",
    heading: `Connect ${harness.name}`,
    action: "Sign in ↗",
    reconnect: "Reconnect ↗",
    short: "OAuth",
    broken: "Sign-in expired",
  }),
  key: (harness, provider) => ({
    title: `${provider.name} API key`,
    heading: `Connect ${harness.name}`,
    action: "Add key",
    reconnect: "Reconnect",
    short: "API key",
    broken: "Key rejected",
  }),
};

export const routeCopy = (
  harness: HarnessId,
  access: ConnectionAccessKind
): RouteCopy => {
  const info = HARNESS_INFO[harness];
  return ROUTE_COPY[access](info, PROVIDERS[info.provider]);
};
