import { describe, expect, test } from "bun:test";
import { AgentCredentialId } from "@avazal/schema/agents/runs/ids";
import type { AgentOption } from "@/agents/composer/agent-choices";
import { defaultAgentView } from "@/components/settings/slack/default-agent-view";

const DEVIN: AgentOption = {
  harness: "devin",
  id: AgentCredentialId.make("acred_devin"),
  name: "Devin",
  targets: [],
};

const pick = (id: string) => ({
  credentialId: AgentCredentialId.make(`acred_${id}`),
  targetId: null,
});

describe("default agent view", () => {
  test("no default asks on the first pick", () => {
    expect(defaultAgentView(null, [DEVIN])).toEqual({
      _tag: "Ask",
      label: "Ask me",
    });
  });

  test("Avazal is its own default", () => {
    expect(defaultAgentView("avazal", []).label).toBe("Avazal");
  });

  test("a usable agent shows its name", () => {
    expect(defaultAgentView(pick("devin"), [DEVIN])).toEqual({
      _tag: "Agent",
      label: "Devin",
      option: DEVIN,
    });
  });

  test("an agent whose credential is no longer usable shows as unavailable, never as Avazal", () => {
    expect(defaultAgentView(pick("revoked"), [DEVIN])).toEqual({
      _tag: "Missing",
      label: "Agent unavailable",
    });
  });
});
