import { describe, expect, test } from "bun:test";
import type { AgentProfile } from "@avazal/schema/tasks/agent-claim";
import { AGENTS } from "@/components/dev/chat/backends/fixture-agents";
import { agentAvatar } from "@/tasks/agents/agent-avatar";

const PICTURE = "/v1/agents/pictures/c7a2d3e8k4m9";

const profile = (patch: Partial<AgentProfile>): AgentProfile => ({
  name: "Claude",
  harness: "claude",
  picture: null,
  captain: null,
  ...patch,
});

describe("agentAvatar", () => {
  test("a captain wins over its picture and harness", () => {
    expect(agentAvatar({ ...AGENTS.ada.profile, picture: PICTURE })._tag).toBe(
      "Captain"
    );
  });

  test("a picture wins over the harness logo", () => {
    expect(agentAvatar(profile({ picture: PICTURE }))).toEqual({
      _tag: "Picture",
      src: PICTURE,
    });
  });

  test("the harness logo is the last resort", () => {
    expect(agentAvatar(profile({}))).toEqual({
      _tag: "Harness",
      harness: "claude",
    });
  });

  test("an agent with no harness falls back to its initials", () => {
    expect(agentAvatar(profile({ harness: null }))).toEqual({
      _tag: "Picture",
      src: null,
    });
  });
});
