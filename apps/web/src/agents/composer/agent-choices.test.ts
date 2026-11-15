import { describe, expect, test } from "bun:test";
import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import { AgentCredentialId } from "@avazal/schema/agents/runs/ids";
import {
  agentChoices,
  agentModeReducer,
  IDLE_AGENT,
  steppedKey,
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

const CHOICES = agentChoices([
  credential("devin", {
    targets: [
      { id: "acme/web", label: "acme/web" },
      { id: "acme/api", label: "acme/api" },
    ],
  }),
  credential("capy", { harness: "capy" }),
  credential("claude", { harness: "claude", status: "broken" }),
]);

describe("agentChoices", () => {
  test("lists one row per usable agent and target", () => {
    expect(CHOICES.map((choice) => [choice.name, choice.target?.id])).toEqual([
      ["Devin", "acme/web"],
      ["Devin", "acme/api"],
      ["Capy", undefined],
    ]);
  });

  test("keys a pick by credential and target", () => {
    expect(CHOICES.map((choice) => choice.key)).toEqual([
      "acred_devin:acme/web",
      "acred_devin:acme/api",
      "acred_capy:",
    ]);
  });
});

describe("steppedKey", () => {
  test.each([
    ["acred_devin:acme/web", 1, "acred_devin:acme/api"],
    ["acred_capy:", 1, "acred_devin:acme/web"],
    ["acred_devin:acme/web", -1, "acred_capy:"],
    [undefined, 1, "acred_devin:acme/web"],
  ] as const)("from %p by %p is %p", (from, by, expected) => {
    expect(steppedKey(CHOICES, from, by)).toBe(expected);
  });

  test("is undefined with nothing to pick", () => {
    expect(steppedKey([], undefined, 1)).toBeUndefined();
  });
});

describe("agentModeReducer", () => {
  test("choosing an agent enters agent mode", () => {
    expect(
      agentModeReducer(IDLE_AGENT, {
        type: "chosen",
        key: "acred_capy:",
        picking: true,
      })
    ).toEqual({ active: true, key: "acred_capy:", picking: true });
  });

  test("toggling closes the list", () => {
    expect(
      agentModeReducer(
        { active: true, key: null, picking: true },
        { type: "toggled", active: false }
      )
    ).toEqual({ active: false, key: null, picking: false });
  });

  test("closing keeps the chosen agent", () => {
    const state = { active: true, key: "acred_capy:", picking: true };
    expect(agentModeReducer(state, { type: "closed" })).toEqual({
      ...state,
      picking: false,
    });
  });

  test("sending returns to the default mode and keeps the agent", () => {
    expect(
      agentModeReducer(
        { active: true, key: "acred_capy:", picking: false },
        { type: "sent" }
      )
    ).toEqual({ active: null, key: "acred_capy:", picking: false });
  });
});
