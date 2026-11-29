import { describe, expect, test } from "bun:test";
import type { AgentCredentialId } from "@avazal/schema/agents/runs/ids";
import { renderToStaticMarkup } from "react-dom/server";
import { AgentPill } from "@/components/triggers/pills/agent-pill";
import { shownAgent } from "@/triggers/shown-agent";

const connected = {
  _tag: "Connected",
  credentialId: "acred_a" as AgentCredentialId,
  targetId: null,
} as const;

describe("shownAgent", () => {
  test("the Avazal agent shows as Avazal without asking for a credential", () => {
    expect(shownAgent({ _tag: "Avazal" }, () => "claude")).toBe("avazal");
  });

  test("a connected agent shows its harness, and a missing one shows nothing", () => {
    expect(shownAgent(connected, () => "claude")).toBe("claude");
    expect(shownAgent(connected, () => null)).toBeNull();
    expect(shownAgent(null, () => null)).toBeNull();
  });
});

describe("AgentPill", () => {
  test("names the Avazal agent instead of asking to pick one", () => {
    const html = renderToStaticMarkup(<AgentPill harness="avazal" />);
    expect(html).toContain(">Avazal</span>");
    expect(html).not.toContain("Pick an agent");
  });

  test("still asks to pick an agent when there is none", () => {
    expect(renderToStaticMarkup(<AgentPill harness={null} />)).toContain(
      "Pick an agent"
    );
  });
});
