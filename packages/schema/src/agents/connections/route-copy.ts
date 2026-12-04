import type { HarnessId } from "@avazal/harnesses/schema/harness";
import { HARNESS_INFO, type HarnessInfo } from "../runs/catalog";
import type { ConnectionAccessKind } from "./access";
import { PROVIDERS, type ProviderInfo } from "./providers";

export interface RouteCopy {
  readonly action: string;
  readonly broken: string;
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
    action: "Connect",
    short: "your plan",
    broken: "Signed out",
  }),
  routine: () => ({
    title: "Connect a routine",
    action: "Paste",
    short: "routine",
    broken: "Token rejected",
  }),
  oauth: () => ({
    title: "Connect with OAuth",
    action: "Sign in ↗",
    short: "OAuth",
    broken: "Sign-in expired",
  }),
  key: (_, provider) => ({
    title: `${provider.name} API key`,
    action: "Add key",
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
