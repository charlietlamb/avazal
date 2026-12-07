import type { ConnectionSource } from "@/ledger/api/contract/source";
import {
  isActive,
  ownsConnection,
} from "@/ledger/features/sources/connection-state";
import {
  useConnect,
  useConnectable,
} from "@/ledger/features/sources/use-connect";
import { useManager } from "@/ledger/features/sources/use-manager";

export interface ConnectOption {
  readonly label: string;
  readonly run: () => void;
}

export type ConnectionActionsState = ReturnType<typeof useConnectionActions>;

export function useConnectionActions(source: ConnectionSource) {
  const connect = useConnect();
  const connectable = useConnectable(source.kind);
  const manager = useManager();
  const mine = ownsConnection(source);
  const active = isActive(source.status) && mine;
  const revoked = source.status === "revoked";
  const slack = source.kind === "slack" ? source.slack : undefined;
  const admin = slack !== undefined && manager;
  const organization = admin && slack.organization;
  const known = slack !== undefined || (source.kind === "github" && !revoked);
  const connectAs = (asOrganization: boolean) => () =>
    connect.mutate({
      kind: source.kind,
      ...(known ? { id: source.id } : {}),
      ...(asOrganization ? { organization: true } : {}),
    });
  const personal: (ConnectOption & { readonly short: string }) | undefined =
    active
      ? undefined
      : {
          label: mine ? "Reconnect" : "Connect your Slack",
          run: connectAs(false),
          short: mine ? "Reconnect" : "Connect",
        };
  const forOrganization: ConnectOption | undefined =
    admin && !organization
      ? {
          label: "Connect for organization",
          run: connectAs(true),
        }
      : undefined;
  return {
    active,
    connectable,
    forOrganization,
    managed: !revoked && (active || source.kind === "github" || organization),
    opening: connect.isPending || connect.isSuccess,
    organization,
    personal,
    reverify: () => connect.mutate({ kind: "github", id: source.id }),
  };
}
