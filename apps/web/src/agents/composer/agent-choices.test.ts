import { describe, expect, test } from "bun:test";
import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import { AgentCredentialId } from "@avazal/schema/agents/runs/ids";
import {
  agentModeReducer,
  agentOptions,
  IDLE_AGENT,
  remembered,
  selectedChoice,
  stepped,
} from "@/agents/composer/agent-choices";

const credential = (
  id: string,
  fields: Partial<CredentialView> = {}
): CredentialView => ({
  id: AgentCredentialId.make(`acred_${id}`),
  harness: "devin",
  label: "Team",
  principal: "team@acme.com",
  hint: "••••",
  shared: true,
  mine: false,
  status: "ok",
  targets: [],
  createdAt: new Date(0),
  ...fields,
});

const DEVIN = AgentCredentialId.make("acred_devin");
const CAPY = AgentCredentialId.make("acred_capy");

const OPTIONS = agentOptions([
  credential("devin", {
    targets: [
      { id: "acme/web", label: "acme/web" },
      { id: "acme/api", label: "acme/api" },
    ],
  }),
  credential("capy", { harness: "capy" }),
  credential("claude", { harness: "claude", status: "broken" }),
]);

describe("agentOptions", () => {
  test("lists each usable agent once with its projects", () => {
    expect(
      OPTIONS.map((option) => [option.name, option.targets.length])
    ).toEqual([
      ["Devin", 2],
      ["Capy", 0],
    ]);
  });
});

describe("selectedChoice", () => {
  test("defaults to the first agent and its first project", () => {
    expect(selectedChoice(OPTIONS, [])?.pick).toEqual({
      credentialId: DEVIN,
      targetId: "acme/web",
    });
  });

  test("uses the last agent with the project it last used", () => {
    const picks = remembered([{ credentialId: DEVIN, targetId: "acme/api" }], {
      credentialId: CAPY,
      targetId: null,
    });
    expect(selectedChoice(OPTIONS, picks)?.name).toBe("Capy");
    expect(selectedChoice(OPTIONS, picks.slice(1))?.target?.id).toBe(
      "acme/api"
    );
  });

  test("falls back to the first project when the remembered one is gone", () => {
    expect(
      selectedChoice(OPTIONS, [{ credentialId: DEVIN, targetId: "gone" }])
        ?.target?.id
    ).toBe("acme/web");
  });

  test("is undefined with no usable agent", () => {
    expect(selectedChoice([], [])).toBeUndefined();
  });
});

describe("stepped", () => {
  test.each([
    [1, 1, 2],
    [3, 1, 1],
    [1, -1, 3],
    [9, 1, 1],
  ] as const)("from %p by %p is %p", (from, by, expected) => {
    expect(stepped([1, 2, 3], (item) => item === from, by)).toBe(expected);
  });

  test("is undefined with nothing to step", () => {
    expect(stepped([], () => true, 1)).toBeUndefined();
  });
});

describe("agentModeReducer", () => {
  const pick = { credentialId: CAPY, targetId: null };

  test("choosing an agent enters agent mode", () => {
    expect(
      agentModeReducer(IDLE_AGENT, { type: "chosen", pick, menu: "agents" })
    ).toEqual({ active: true, menu: "agents", pick });
  });

  test("toggling closes the menu", () => {
    expect(
      agentModeReducer(
        { active: true, menu: "targets", pick: null },
        { type: "toggled", active: false }
      )
    ).toEqual({ active: false, menu: "closed", pick: null });
  });

  test("closing the menu keeps the mode", () => {
    expect(
      agentModeReducer(IDLE_AGENT, { type: "browsed", menu: "closed" })
    ).toEqual(IDLE_AGENT);
  });

  test("sending returns to the default mode and keeps the pick", () => {
    expect(
      agentModeReducer({ active: true, menu: "closed", pick }, { type: "sent" })
    ).toEqual({ active: null, menu: "closed", pick });
  });
});
