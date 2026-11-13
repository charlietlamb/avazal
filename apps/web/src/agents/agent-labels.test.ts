import { describe, expect, test } from "bun:test";
import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import { credentialDetail, credentialLabel } from "./agent-labels";

const credential = (label: string, principal: string) =>
  ({ harness: "capy", label, principal }) as CredentialView;

describe("credential labels", () => {
  test("a key named after its agent is not repeated", () => {
    expect(credentialLabel(credential("Capy", "Capy API key"))).toBe("Capy");
    expect(credentialDetail(credential("Capy", "Capy API key"))).toBe(
      "Capy · Capy API key"
    );
  });

  test("a renamed key keeps its name", () => {
    expect(credentialDetail(credential("Team", "ops@acme.com"))).toBe(
      "Capy · Team · ops@acme.com"
    );
  });
});
