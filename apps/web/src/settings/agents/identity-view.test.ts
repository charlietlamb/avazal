import { describe, expect, test } from "bun:test";
import { botStatus } from "@avazal/schema/agents/identity-posting";
import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import {
  frontsSummary,
  handleFrom,
  identityStatus,
  previewMode,
  sameFronts,
} from "@/settings/agents/identity-view";

const workspace = ChatWorkspaceId.make("chws_test");
const full = botStatus(workspace, [
  "chat:write",
  "chat:write.customize",
  "app_mentions:read",
  "channels:history",
  "im:history",
  "im:read",
  "im:write",
]);
const plain = botStatus(workspace, ["chat:write"]);

const identity = (fields: object) =>
  ({
    enabled: true,
    fronts: { _tag: "Keys" },
    posting: { _tag: "SharedBot" },
    ...fields,
  }) as Parameters<typeof identityStatus>[0];

describe("handleFrom", () => {
  test.each([
    ["Claude", "claude"],
    ["Grok Bot", "grok-bot"],
    ["  Release Captain!! ", "release-captain"],
    ["42 Agent", "agent"],
  ])("%s becomes %s", (name, handle) => {
    expect(handleFrom(name)).toBe(handle);
  });
});

describe("identityStatus", () => {
  test("paused wins over everything", () => {
    expect(identityStatus(identity({ enabled: false }), 0, plain).label).toBe(
      "Paused"
    );
  });

  test("a shared-bot identity needs a reinstall when the bot lacks personas", () => {
    expect(identityStatus(identity({}), 1, plain).label).toBe(
      "Needs reinstall"
    );
  });

  test("keys-fronted identities without keys say so", () => {
    expect(identityStatus(identity({}), 0, full).label).toBe("No keys");
  });

  test("otherwise it is active", () => {
    expect(identityStatus(identity({}), 2, full).label).toBe("Active");
    expect(identityStatus(identity({}), 0, undefined).label).toBe("No keys");
  });
});

describe("previewMode", () => {
  test("follows posting and bot capability", () => {
    expect(previewMode({ _tag: "AsOwner" }, full)).toBe("owner");
    expect(previewMode({ _tag: "SharedBot" }, full)).toBe("persona");
    expect(previewMode({ _tag: "SharedBot" }, plain)).toBe("plain");
    expect(previewMode({ _tag: "SharedBot" }, undefined)).toBe("plain");
  });
});

describe("sameFronts", () => {
  test("compares by kind and target", () => {
    expect(sameFronts({ _tag: "Keys" }, { _tag: "Keys" })).toBe(true);
    expect(
      sameFronts(
        { _tag: "Harness", harness: "claude" },
        { _tag: "Harness", harness: "codex" }
      )
    ).toBe(false);
  });
});

describe("frontsSummary", () => {
  const claude = {
    id: "acred_claude",
    harness: "claude",
    label: "",
    principal: "me@avazal.com",
  } as unknown as Parameters<typeof frontsSummary>[1][number];

  test("names the kind and the target", () => {
    expect(frontsSummary({ _tag: "Keys" }, [])).toEqual({
      label: "Any key",
      hint: "Scripts, bots, the desktop app",
    });
    expect(frontsSummary({ _tag: "Harness", harness: "claude" }, [])).toEqual({
      label: "Claude Code",
      hint: "any connection",
    });
    expect(
      frontsSummary({ _tag: "Connection", connectionId: claude.id }, [claude])
    ).toEqual({ label: "Claude Code", hint: "me@avazal.com" });
  });
});
