import type { ConnectionSource } from "@/ledger/api/contract/source";
import {
  isActive,
  ownsConnection,
} from "@/ledger/features/sources/connection-state";

export type Editing = "personal" | "organization";

export interface TargetTab {
  readonly connected: boolean;
  readonly value: Editing;
}

export const TAB_LABEL = {
  personal: "Personal",
  organization: "Organization",
} as const satisfies Record<Editing, string>;

export const SAVES_TO = {
  personal: "saves to your connection",
  organization: "saves to the organization bot",
} as const satisfies Record<Editing, string>;

export const confirmLabelOf = (via: Editing | undefined, label: string) =>
  via === "organization" ? "Join channels" : label;

export const targetTabsOf = (
  source: ConnectionSource,
  manager: boolean
): readonly TargetTab[] => {
  if (source.kind !== "slack") {
    return [];
  }
  const personal: TargetTab = {
    value: "personal",
    connected: ownsConnection(source) && isActive(source.status),
  };
  return manager
    ? [
        personal,
        { value: "organization", connected: source.slack.organization },
      ]
    : [personal];
};

export const tabDetail = (tab: TargetTab, picked: number) =>
  tab.connected ? String(picked) : "Off";
