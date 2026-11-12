import { describe, expect, test } from "bun:test";
import type { AgentIdentity, AgentIdentityId } from "./identity";
import { pickIdentity } from "./pick-identity";

const identity = (id: string, name: string, enabled = true) =>
  ({ id, name, enabled }) as AgentIdentity;

const claude = identity("id-claude", "Claude");
const grok = identity("id-grok", "Grok");
const paused = identity("id-paused", "Paused", false);

const pick = (
  identities: readonly AgentIdentity[],
  remembered?: string,
  client = "claude-code"
) => pickIdentity(client, identities, remembered as AgentIdentityId);

describe("pickIdentity", () => {
  test("creates a clean persona named after the client when there is none", () => {
    expect(pick([])).toMatchObject({
      _tag: "Create",
      name: "Claude",
      handle: "claude",
    });
    expect(pick([], undefined, "codex")).toMatchObject({ name: "Codex" });
    expect(pick([paused], undefined, "unknown")).toMatchObject({
      _tag: "Create",
      name: "Agent",
    });
  });

  test("reuses the remembered identity", () => {
    expect(pick([claude, grok], "id-grok")).toMatchObject({
      _tag: "Use",
      identity: grok,
    });
  });

  test("ignores a remembered identity that is paused", () => {
    expect(pick([claude, grok, paused], "id-paused")).toMatchObject({
      identity: claude,
    });
  });

  test("uses the only enabled identity", () => {
    expect(pick([grok, paused])).toMatchObject({ _tag: "Use", identity: grok });
  });

  test("prefers the identity named after the client", () => {
    expect(pick([grok, claude])).toMatchObject({ identity: claude });
  });

  test("asks once when it cannot tell", () => {
    const codexOnly = identity("id-codex", "Codex");
    expect(pick([grok, codexOnly])).toMatchObject({
      _tag: "Ask",
      identities: [grok, codexOnly],
    });
  });
});
