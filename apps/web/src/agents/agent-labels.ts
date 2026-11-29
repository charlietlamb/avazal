import type { Access } from "@avazal/schema/agents/connections/access";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { RunSource } from "@avazal/schema/agents/runs/run";

const joined = (parts: readonly string[]) => [...new Set(parts)].join(" · ");

export const credentialLabel = (credential: Connection) =>
  joined([HARNESS_INFO[credential.harness].name, credential.label]);

export const credentialDetail = (credential: Connection) =>
  joined([
    HARNESS_INFO[credential.harness].name,
    credential.label,
    credential.principal,
  ]);

export const sourceLabel = (source: RunSource) =>
  source._tag === "Direct" ? null : source.label;

export const keyOwner = (credential: Connection | undefined) => {
  if (credential === undefined) {
    return null;
  }
  return credential.mine ? "your key" : "team key";
};

export const accessHint = (access: Access) =>
  access._tag === "Key" ? access.hint : access._tag;

export const isUsable = (credential: Connection) => credential.status === "ok";
