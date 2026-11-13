import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import type { RunSource } from "@avazal/schema/agents/runs/run";

const joined = (parts: readonly string[]) => [...new Set(parts)].join(" · ");

export const credentialLabel = (credential: CredentialView) =>
  joined([HARNESS_INFO[credential.harness].name, credential.label]);

export const credentialDetail = (credential: CredentialView) =>
  joined([
    HARNESS_INFO[credential.harness].name,
    credential.label,
    credential.principal,
  ]);

export const sourceLabel = (source: RunSource) =>
  source._tag === "Direct" ? null : source.label;

export const keyOwner = (credential: CredentialView | undefined) => {
  if (credential === undefined) {
    return null;
  }
  return credential.mine ? "your key" : "team key";
};

export const isUsable = (credential: CredentialView) =>
  credential.status === "ok";
