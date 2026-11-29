import { describe, expect, test } from "bun:test";
import {
  type AgentIdentity,
  AgentIdentityId,
  DEFAULT_MODEL,
  frontingIdentity,
  modelProblem,
  nameLooksTaken,
} from "./identity";
import { AgentConnectionId } from "./runs/ids";

const connectionId = AgentConnectionId.make("acred_laptop");

const identity = (
  id: string,
  overrides: Partial<AgentIdentity> = {}
): AgentIdentity =>
  ({
    ...DEFAULT_MODEL,
    id: AgentIdentityId.make(`agid_${id}`),
    name: id,
    handle: id,
    audience: "owner",
    enabled: true,
    ...overrides,
  }) as AgentIdentity;

describe("modelProblem", () => {
  test("the default model is valid", () => {
    expect(modelProblem({ ...DEFAULT_MODEL, audience: "owner" })).toBeNull();
  });

  test.each([
    [{ posting: { _tag: "AsOwner" } }, "org"],
    [{ postAsOwnerFallback: true }, "org"],
  ] as const)("post as me is refused for an org audience", (patch, audience) => {
    expect(
      modelProblem({ ...DEFAULT_MODEL, ...patch, audience })
    ).not.toBeNull();
  });

  test("post as me is refused for an org identity", () => {
    expect(
      modelProblem({
        ...DEFAULT_MODEL,
        scope: "org",
        audience: "owner",
        posting: { _tag: "AsOwner" },
      })
    ).not.toBeNull();
  });

  test("post as me is allowed for a personal owner-only identity", () => {
    expect(
      modelProblem({
        ...DEFAULT_MODEL,
        audience: "owner",
        posting: { _tag: "AsOwner" },
      })
    ).toBeNull();
  });

  test("only org identities get their own Slack app", () => {
    const ownApp = { _tag: "OwnApp", appId: "A0CLAUDE" } as const;
    expect(
      modelProblem({ ...DEFAULT_MODEL, audience: "owner", posting: ownApp })
    ).not.toBeNull();
    expect(
      modelProblem({
        ...DEFAULT_MODEL,
        scope: "org",
        audience: "org",
        posting: ownApp,
      })
    ).toBeNull();
  });
});

describe("frontingIdentity", () => {
  const byHarness = identity("claude", {
    fronts: { _tag: "Harness", harness: "claude" },
  });
  const byConnection = identity("laptop", {
    fronts: { _tag: "Connection", connectionId },
  });

  test("the identity fronting the run's connection wins over its harness", () => {
    expect(
      frontingIdentity([byHarness, byConnection], {
        connectionId,
        harness: "claude",
      })
    ).toBe(byConnection);
  });

  test("the harness identity fronts runs on any other connection", () => {
    expect(
      frontingIdentity([byHarness, byConnection], {
        connectionId: AgentConnectionId.make("acred_other"),
        harness: "claude",
      })
    ).toBe(byHarness);
  });

  test("paused and key-only identities front nothing", () => {
    expect(
      frontingIdentity([identity("keys"), { ...byHarness, enabled: false }], {
        connectionId,
        harness: "claude",
      })
    ).toBeUndefined();
  });
});

describe("nameLooksTaken", () => {
  test.each(["Slackbot", "avazal", " Charlie Lamb "])("%s is taken", (name) => {
    expect(nameLooksTaken(name, ["Charlie Lamb"])).toBe(true);
  });

  test("an agent name is free", () => {
    expect(nameLooksTaken("Claude", ["Charlie Lamb"])).toBe(false);
  });
});
