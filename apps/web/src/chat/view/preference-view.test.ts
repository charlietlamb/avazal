import { describe, expect, test } from "bun:test";
import type { Member } from "@avazal/schema/chat/chat";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { shownName } from "@/chat/view/preference-view";

const member = (displayName: string | null): Member => ({
  workspaceId: ChatWorkspaceId.make("chws_one"),
  externalId: ExternalId.make("U0MAYA"),
  orgExternalId: null,
  kind: "person",
  name: "Maya Chen",
  displayName,
  title: null,
  email: null,
  avatarUrl: null,
  avatarImages: [],
  timeZone: null,
  pronouns: null,
  fields: [],
  status: null,
  deleted: false,
  guest: false,
  admin: false,
});

describe("shownName", () => {
  test("prefers the display name when asked and one is set", () => {
    expect(shownName(member("maya"), "Unknown", "display")).toBe("maya");
    expect(shownName(member("  "), "Unknown", "display")).toBe("Maya Chen");
    expect(shownName(member(null), "Unknown", "display")).toBe("Maya Chen");
  });

  test("uses the full name when asked, and the fallback for unknown members", () => {
    expect(shownName(member("maya"), "Unknown", "full")).toBe("Maya Chen");
    expect(shownName(undefined, "GitHub", "display")).toBe("GitHub");
  });
});
