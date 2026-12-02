import { describe, expect, test } from "bun:test";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import type { AgentOption } from "@/agents/composer/agent-choices";
import { defaultAgentView } from "@/components/settings/slack/default-agent-view";

const DEVIN: AgentOption = {
  access: { _tag: "Key", hint: "••••1234" },
  badge: "Devin ••••1234",
  harness: "devin",
  id: AgentConnectionId.make("acred_devin"),
  name: "Devin",
  shared: false,
  targets: [],
};

const pick = (id: string) => ({
  connectionId: AgentConnectionId.make(`acred_${id}`),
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
