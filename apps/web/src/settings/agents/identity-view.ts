import type {
  AgentIdentity,
  IdentityAudience,
  IdentityReach,
} from "@avazal/schema/agents/identity";
import { scopeSummary } from "@/settings/api-keys/agent-scope-options";

const NON_HANDLE = /[^a-z0-9]+/g;
const EDGE_DASHES = /^-+|-+$/g;
const LEADING_NON_LETTERS = /^[^a-z]+/;

export const AUDIENCE_LABELS: Record<IdentityAudience, string> = {
  owner: "Only you",
  org: "Anyone in the workspace",
};

export const REACH_LABELS: Record<IdentityReach["_tag"], string> = {
  Owner: "Anywhere you can post",
  Channels: "Chosen channels",
};

const reachSummary = (reach: IdentityReach) =>
  reach._tag === "Owner"
    ? "Posts anywhere you can"
    : `Posts in ${reach.conversationIds.length} ${reach.conversationIds.length === 1 ? "channel" : "channels"}`;

export const identitySummary = (identity: AgentIdentity) =>
  [
    `@${identity.handle}`,
    scopeSummary(identity.permissions),
    reachSummary(identity.reach),
    `${AUDIENCE_LABELS[identity.audience]} can prompt it`,
  ].join(" · ");

export const handleFrom = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replaceAll(NON_HANDLE, "-")
    .replaceAll(EDGE_DASHES, "")
    .replace(LEADING_NON_LETTERS, "")
    .slice(0, 24);
