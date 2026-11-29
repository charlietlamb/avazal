import type { Connection } from "@avazal/schema/agents/connections/connection";
import type {
  AgentIdentity,
  Fronts,
  IdentityAudience,
  IdentityReach,
  Posting,
} from "@avazal/schema/agents/identity";
import type { BotStatus } from "@avazal/schema/agents/identity-posting";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { StatusTone } from "@avazal/ui/lib/styles/buttons/badge-styles";
import { credentialLabel } from "@/agents/agent-labels";

const NON_HANDLE = /[^a-z0-9]+/g;
const EDGE_DASHES = /^-+|-+$/g;
const LEADING_NON_LETTERS = /^[^a-z]+/;

export const audienceLabel = (audience: IdentityAudience, workspace: string) =>
  audience === "owner" ? "Only you" : `Everyone in ${workspace}`;

export const reachLabel = (reach: IdentityReach["_tag"], count: number) => {
  if (reach === "Owner") {
    return "Anywhere you can post";
  }
  if (count === 0) {
    return "Chosen channels";
  }
  return `${count} ${count === 1 ? "channel" : "channels"}`;
};

export const sameFronts = (a: Fronts, b: Fronts) => {
  if (a._tag === "Connection") {
    return b._tag === "Connection" && a.connectionId === b.connectionId;
  }
  if (a._tag === "Harness") {
    return b._tag === "Harness" && a.harness === b.harness;
  }
  return b._tag === "Keys";
};

export const frontsLabel = (
  fronts: Fronts,
  connections: readonly Connection[]
) => {
  if (fronts._tag === "Harness") {
    return HARNESS_INFO[fronts.harness].name;
  }
  if (fronts._tag === "Connection") {
    const connection = connections.find(({ id }) => id === fronts.connectionId);
    return connection === undefined
      ? "A connection"
      : credentialLabel(connection);
  }
  return "Keys";
};

export const postingLabel = (identity: AgentIdentity) =>
  identity.posting._tag === "AsOwner" ? "Post as me" : "Avazal bot";

export const primaryBot = (statuses: readonly BotStatus[]) =>
  statuses.find(({ installed }) => installed);

const needsReinstall = (
  identity: Pick<AgentIdentity, "posting">,
  bot: BotStatus | undefined
) =>
  identity.posting._tag === "SharedBot" &&
  bot !== undefined &&
  !bot.capabilities.persona;

export const identityStatus = (
  identity: AgentIdentity,
  keys: number,
  bot: BotStatus | undefined
): { readonly label: string; readonly tone: StatusTone } => {
  if (!identity.enabled) {
    return { label: "Paused", tone: "neutral" };
  }
  if (needsReinstall(identity, bot)) {
    return { label: "Needs reinstall", tone: "warning" };
  }
  if (identity.fronts._tag === "Keys" && keys === 0) {
    return { label: "No keys", tone: "neutral" };
  }
  return { label: "Active", tone: "ok" };
};

export const handleFrom = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replaceAll(NON_HANDLE, "-")
    .replaceAll(EDGE_DASHES, "")
    .replace(LEADING_NON_LETTERS, "")
    .slice(0, 24);

export type PreviewMode = "owner" | "persona" | "plain";

export const previewMode = (
  posting: Posting,
  bot: BotStatus | undefined
): PreviewMode => {
  if (posting._tag === "AsOwner") {
    return "owner";
  }
  return bot?.capabilities.persona === true ? "persona" : "plain";
};

export const accountOf = (connection: Connection) =>
  connection.label === "" ? connection.principal : connection.label;

export const frontsSummary = (
  fronts: Fronts,
  connections: readonly Connection[]
): { readonly hint: string; readonly label: string } => {
  if (fronts._tag === "Keys") {
    return { label: "Any key", hint: "Scripts, bots, the desktop app" };
  }
  if (fronts._tag === "Harness") {
    return { label: HARNESS_INFO[fronts.harness].name, hint: "any connection" };
  }
  const connection = connections.find(({ id }) => id === fronts.connectionId);
  return connection === undefined
    ? { label: "A connection", hint: "no longer connected" }
    : {
        label: HARNESS_INFO[connection.harness].name,
        hint: accountOf(connection),
      };
};
